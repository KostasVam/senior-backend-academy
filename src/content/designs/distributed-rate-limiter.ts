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
        '- Limit requests by a configurable key: API key, user, IP address, or a combination with an endpoint group.\n- Support several rules per request (for example per key per second and per key per day).\n- Reject over-limit requests with **HTTP 429** and tell the client when to retry (`Retry-After`, and the `RateLimit` header fields).\n- Rules are changed at runtime by operators without redeploying, and an emergency change to one named client or key (a block or a lower limit, with an automatic expiry) takes effect within about a minute; other changes are rolled out in stages.\n- Allow bursts up to a configured size, not only a flat rate.\n- Provide per-client visibility: current usage, rejections.\n\nOut of scope unless asked: billing-grade metering, DDoS protection at the network layer, per-request cost weighting.\n\n**Hierarchical limits.** Limits nest: a tenant has an overall allowance shared by all its keys, each key has its own, and an endpoint group can be tighter still. A request must pass every applicable level, and tokens are taken from all of them or from none, so a rejected request does not drain the levels it passed. Precedence is explicit: the most specific rule for a key overrides the default, and no key may exceed its tenant.',
      rubric: [
        {
          id: 'keys',
          text: 'Identifies what a limit is keyed on, and that several rules can apply to one request',
          weight: 2,
          level: 'must',
        },
        {
          id: 'response',
          text: 'Specifies the rejection contract: 429 with retry information',
          weight: 2,
          level: 'must',
        },
        { id: 'dynamic', text: 'Covers runtime rule changes and how fast they must apply', weight: 1, level: 'senior' },
        { id: 'scope', text: 'States what is out of scope (billing, network-layer DDoS)', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements, with numbers where you can.',
      prompts: [
        'How much latency may the limiter add?',
        'How accurate must enforcement be?',
        'What availability does it need relative to the API?',
      ],
      reference:
        "- **Latency:** the check is on the hot path of every request. Budget about 1 to 2 ms at p99.\n- **Availability:** the limiter must not be less available than the API it protects. Its failure must not become a full outage.\n- **Accuracy:** approximate is acceptable. Allowing a few percent over the limit during races or failover is fine; systematically blocking legitimate clients is not. (If the limit protects money or a hard quota, this changes.)\n- **Scalability:** horizontal, with no coordination between gateway instances on the request path beyond one call to the shared store.\n- **Fairness and isolation:** one client's traffic must not consume another client's allowance.",
      rubric: [
        {
          id: 'latency',
          text: 'Gives a latency budget and recognises the limiter is on every request path',
          weight: 2,
          level: 'must',
        },
        {
          id: 'accuracy',
          text: 'Makes the accuracy requirement explicit and ties it to the purpose of the limit',
          weight: 2,
          level: 'must',
        },
        {
          id: 'availability',
          text: 'Requires that limiter failure does not take the API down',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    workload: {
      brief:
        'Assume: 20,000 requests per second at peak across the platform, about 1 million distinct limit keys active in any minute, two rules evaluated per request, and 30 gateway instances.',
      prompts: [
        'Is this read-heavy or write-heavy for the counter store?',
        'How skewed is the key distribution likely to be?',
      ],
      reference:
        'Every request **writes** (it consumes allowance), so the counter store sees a write-heavy, tiny-payload workload: 40,000 small atomic operations per second at peak. Keys are heavily skewed: a handful of large clients generate a large share of traffic, which creates hot keys. Entries are short-lived, so TTLs keep memory bounded.',
      rubric: [
        {
          id: 'write-heavy',
          text: 'Recognises that each check mutates state, so the store is write-heavy',
          weight: 2,
          level: 'must',
        },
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
        {
          id: 'conclusion',
          text: 'Drew a design conclusion from the numbers (in-memory store, memory is not the constraint)',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief: 'Define the contracts: what a client sees, and the internal interface the gateway calls for each request.',
      prompts: [
        'What does the rejection response contain?',
        'What is the signature of the internal check?',
        'How are rules represented?',
      ],
      reference:
        '**Client-facing**\n\n```\nHTTP/1.1 429 Too Many Requests\nRetry-After: 2\nRateLimit-Policy: "per-second";q=100;w=1\nRateLimit: "per-second";a=0;w=2\n```\n\nSuccessful responses carry the same `RateLimit` fields so well-behaved clients can pace themselves. `Retry-After` with 429 is standard (RFC 6585). The `RateLimit` and `RateLimit-Policy` fields follow the IETF draft, which is still a draft and has changed shape between versions; many APIs still send the older, non-standard `X-RateLimit-Limit`, `-Remaining` and `-Reset` headers.\n\n**Internal check** (library call or RPC):\n\n```\ncheck(descriptors: [{key: "apikey:abc", rule: "per-second"}, ...], cost: 1)\n  -> { allowed: bool, remaining: int, retryAfterMs: int }\n```\n\nAll rules for a request are evaluated in **one** round trip.\n\n**Rule definition**\n\n```\n{ "id": "default-per-key", "match": {"endpointGroup": "*"},\n  "key": ["apiKey"], "algorithm": "token-bucket",\n  "rate": 100, "per": "second", "burst": 200 }\n```',
      rubric: [
        { id: 'status', text: 'Uses 429 and gives the client retry timing', weight: 2, level: 'must' },
        {
          id: 'single-call',
          text: 'Evaluates all applicable rules in a single call to the store',
          weight: 2,
          level: 'senior',
        },
        { id: 'headers', text: 'Exposes remaining allowance on successful responses', weight: 1, level: 'senior' },
      ],
    },
    dataModel: {
      brief: 'Decide what state is stored per limit key, and choose the counting algorithm.',
      prompts: [
        'Which algorithm, and what are its alternatives?',
        'What exactly is stored per key, and when does it expire?',
      ],
      reference:
        '**Token bucket**, stored as two fields per key: `tokens` (remaining) and `ts` (last refill time). On each request an atomic script computes the refill since `ts`, caps it at the burst size, and takes one token if available. The key has a TTL of about twice the time needed to refill completely, so idle keys vanish.\n\nAlternatives and why they were not chosen as the default:\n\n- **Fixed window counter** (`INCR` plus `EXPIRE`): simplest and cheapest, but allows up to twice the limit across a window boundary.\n- **Sliding window log** (sorted set of timestamps): exact, but memory grows with the request rate.\n- **Sliding window counter** (weighted current and previous window): a good approximation with two counters; a reasonable choice when bursts are not wanted.\n\nRules live in a relational table and are cached in memory on each gateway instance.',
      rubric: [
        { id: 'algorithm', text: 'Chooses an algorithm and explains its burst behaviour', weight: 2, level: 'must' },
        {
          id: 'alternatives',
          text: 'Compares at least two alternatives with their accuracy and memory trade-offs',
          weight: 2,
          level: 'senior',
        },
        { id: 'atomic', text: 'Requires the read-modify-write to be atomic in the store', weight: 3, level: 'must' },
        { id: 'ttl', text: 'Bounds memory with expiry of idle keys', weight: 1, level: 'senior' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: where enforcement runs, where counters live, how rules reach the enforcement point, and what observes it.',
      prompts: ['Where is the limit enforced, and why there?', 'How do gateway instances share state?'],
      reference:
        'Enforcement runs **in the API gateway**, as a filter, before any backend work is done. Each gateway instance holds the rules in memory (refreshed from a rules service) and makes one call per request to a shared Redis deployment, where a Lua script applies the token bucket atomically. The backend services never see rejected requests.\n\nNo gateway instance talks to another. Consistency across the fleet comes entirely from the shared store, which is what makes the gateway tier stateless and horizontally scalable.\n\n**Extension: the API gateway.** The limiter is one filter in a gateway that also terminates TLS, authenticates, routes, and may transform requests. Order matters: authenticate first so limits are keyed on a verified identity, but put a coarse per-address limit **before** authentication so that the authentication step itself cannot be flooded. A gateway concentrates cross-cutting policy; it should not absorb business logic, and it becomes a release dependency for every team, so its configuration is versioned and rolled out like code.',
      rubric: [
        {
          id: 'edge',
          text: 'Enforces at the edge so rejected requests cost the backends nothing',
          weight: 2,
          level: 'must',
        },
        { id: 'shared-state', text: 'Uses shared state so the limit holds across instances', weight: 3, level: 'must' },
        {
          id: 'rules-path',
          text: 'Keeps rule lookup off the per-request network path (local cache)',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    technology: {
      brief: 'Choose concrete technologies and justify each choice against an alternative.',
      prompts: ['Why this counter store?', 'How is atomicity achieved?'],
      reference:
        "- **Redis** for counters: single-threaded command execution gives atomic scripts, sub-millisecond operations, native TTLs. A Lua script (or a Redis Function) performs refill-and-take in one step. `INCR` followed by a separate `EXPIRE` is not atomic and can leave a key without a TTL.\n- **Redis Cluster** when one node is not enough: keys hash to slots, so each bucket lives on one shard. Scripts must touch keys in a single slot, so every bucket a request touches (tenant, key, endpoint group) shares the tenant's hash tag, such as `{tenant:t}`.\n- **PostgreSQL** for rules: tiny, relational, changes need an audit trail.\n- Alternatives: a dedicated rate-limit service (the Envoy model) instead of an in-gateway library; a cloud API gateway's built-in throttling when its granularity is sufficient.",
      rubric: [
        {
          id: 'justify',
          text: 'Justifies the store by the workload (operation rate, latency, TTL), not by familiarity',
          weight: 2,
          level: 'must',
        },
        {
          id: 'script',
          text: 'Explains how atomicity is achieved (script or equivalent), and what goes wrong without it',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'cluster-keys',
          text: 'Addresses multi-key operations under Redis Cluster (hash tags)',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    scaling: {
      brief: 'Explain how the design scales, and where it stops scaling.',
      prompts: ['What is the first bottleneck?', 'How do you handle one very hot key?'],
      reference:
        "Gateways scale horizontally without limit, since they hold no shared state. The counter store is the bottleneck. Scale it by sharding (Redis Cluster): throughput grows with the number of shards as long as keys are spread evenly.\n\nA **hot key** cannot be split by sharding, because one bucket lives on one shard. Options: give very large clients a local pre-allocation (each gateway instance leases a batch of tokens and spends it locally, returning to Redis only for the next batch), which trades accuracy for a large reduction in operations.\n\nPipelining and connection pooling keep the per-request overhead to one round trip.\n\n**More than one region.** A limit can be enforced per region (each region has its own store and a share of the global allowance), globally with asynchronous reconciliation (each region counts locally and periodically exchanges usage, so a client can exceed the global limit by up to one exchange interval per region), or by routing each client to a home region that owns its counters. A synchronous cross-region call per request is almost never acceptable at a 2 ms budget. Which one fits depends on whether the limit protects regional capacity or a global contract.\n\n**Hierarchical limits make the tenant the unit that cannot be split.** All of a tenant's buckets share one hash tag, so that one script can take from every level, and therefore one slot and one shard: adding shards does not spread a very large tenant. Leasing for such a tenant takes tokens from all of its levels at once, so all-or-nothing still holds for what is leased; what is lost is precision in time, not the accounting.",
      rubric: [
        { id: 'bottleneck', text: 'Identifies the shared store as the scaling bottleneck', weight: 2, level: 'must' },
        { id: 'sharding', text: 'Scales the store by sharding on the limit key', weight: 2, level: 'senior' },
        {
          id: 'hot-key',
          text: 'Addresses hot keys with local token leasing or a similar technique, and names its accuracy cost',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    consistency: {
      brief: 'State the consistency and availability choices explicitly.',
      prompts: ['Strong or approximate counting?', 'When the store is unreachable: allow or deny?'],
      reference:
        'Counting is **approximately consistent by design**. Redis replication is asynchronous, so a failover can lose the last moments of counter updates and briefly allow more than the limit. For protecting capacity that is acceptable.\n\nWhen the store is unreachable the limiter must choose:\n\n- **Fail open** (allow): keeps the API available, removes protection for the duration. Appropriate when the limit protects against noisy neighbours.\n- **Fail closed** (deny): preserves the limit, turns a limiter outage into an API outage. Appropriate when the limit enforces a hard quota, a security control (login attempts) or a cost ceiling.\n\nA middle path is to **degrade to local limits**: each gateway instance enforces `limit / instanceCount` in memory until the store returns. The choice should be configurable per rule.',
      rubric: [
        {
          id: 'approximate',
          text: 'States that enforcement is approximate and why that is acceptable here',
          weight: 2,
          level: 'must',
        },
        {
          id: 'fail-mode',
          text: 'Chooses fail-open or fail-closed deliberately and ties the choice to what the limit protects',
          weight: 3,
          level: 'must',
        },
        { id: 'degraded', text: 'Offers a degraded mode such as local per-instance limits', weight: 2, level: 'staff' },
      ],
    },
    failure: {
      brief: 'Walk through the failure modes and what the system does in each.',
      prompts: ['Redis is slow rather than down: what happens?', 'A gateway instance has stale rules: what happens?'],
      reference:
        '- **Store slow:** the dangerous case. Without a tight timeout (a few milliseconds) every request waits and the limiter becomes the outage. Use a short timeout, a circuit breaker, and then the configured fail mode.\n- **Store node fails:** the replica is promoted; counters written since the last replication are lost, so limits are briefly lenient.\n- **Rules service down:** gateways keep using their cached rules. Start-up with no cache needs a safe default.\n- **Clock differences between gateways:** take the time from Redis inside the script, not from the caller.\n- **Client retries after 429:** rejected requests must stay cheap; do not let them consume backend resources.',
      rubric: [
        {
          id: 'slow-store',
          text: 'Treats a slow store as worse than a dead one and bounds it with a timeout and breaker',
          weight: 3,
          level: 'must',
        },
        {
          id: 'failover',
          text: 'Describes what a store failover does to counter accuracy',
          weight: 2,
          level: 'senior',
        },
        { id: 'clock', text: 'Avoids depending on gateway clocks for refill arithmetic', weight: 1, level: 'staff' },
      ],
    },
    security: {
      brief: 'Consider how the limiter can be abused or bypassed.',
      prompts: ['How might a client evade the limit?', 'How can the limiter itself be attacked?'],
      reference:
        "- **Key spoofing:** limits keyed on a client-supplied header are meaningless. Key on the authenticated identity; for anonymous traffic use the client IP as seen by the trusted proxy, not a raw `X-Forwarded-For` value.\n- **Key-space exhaustion:** an attacker sending random keys creates millions of entries. Validate keys before counting and rely on TTLs.\n- **Information leakage:** rate-limit headers reveal limits; that is usually acceptable, but do not reveal other clients' usage.\n- **Rule changes are privileged:** audit them, since raising a limit can be used to enable abuse.\n- Protect the store: no public exposure, authentication and TLS between gateway and Redis.",
      rubric: [
        {
          id: 'identity',
          text: 'Keys limits on authenticated or proxy-verified identity, not on client-controlled input',
          weight: 2,
          level: 'must',
        },
        {
          id: 'cardinality',
          text: 'Considers unbounded key cardinality as an attack on the store',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'admin',
          text: 'Treats rule administration as a privileged, audited operation',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on.',
      prompts: [
        'Which signals show that the limiter is hurting legitimate traffic?',
        'Which show that it is not protecting anything?',
      ],
      reference:
        '- Allowed and rejected request rates, by rule and by client (top-N), to spot a misconfigured rule blocking a legitimate client.\n- Limiter check latency (p50, p99) and error or timeout rate against the store.\n- **Fail-open activations:** a counter and an alert, because fail-open means protection is off.\n- Redis: operations per second, memory, evictions (should be zero), replication lag, slow log.\n- Rule version in use per gateway instance, to detect stale configuration.',
      rubric: [
        {
          id: 'rejections',
          text: 'Tracks rejections per rule and client to catch false positives',
          weight: 2,
          level: 'must',
        },
        {
          id: 'fail-open-alert',
          text: 'Alerts when the limiter is failing open or timing out',
          weight: 2,
          level: 'senior',
        },
        { id: 'store-health', text: 'Monitors store latency, memory and evictions', weight: 1, level: 'senior' },
      ],
    },
    cost: {
      brief:
        'Discuss cost and operational trade-offs of your design against a simpler and a more elaborate alternative.',
      prompts: ['What does the shared store cost you operationally?', 'When would you not build this at all?'],
      reference:
        "The shared store adds a network round trip to every request and a new critical dependency to operate. For a small fleet, **per-instance local limits** (limit divided by instance count) need no infrastructure at all and are often good enough. For most products a **managed gateway's built-in throttling** is cheaper than building and operating a limiter. The custom, shared-store design earns its cost when limits must be accurate across many instances, configurable per client, and observable per client.",
      rubric: [
        {
          id: 'simpler',
          text: 'Names a simpler alternative and when it would be sufficient',
          weight: 2,
          level: 'must',
        },
        {
          id: 'ops',
          text: 'Accounts for the operational cost of a new critical dependency',
          weight: 2,
          level: 'senior',
        },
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
      { label: 'Redis Cluster shards', value: '3' },
      { label: 'Largest partner key at normal peak', value: '5,000 requests/second (one tenant, one key, both rules)' },
      { label: 'Partner key policy', value: '6,000 requests/second with a burst of 3,000' },
      {
        label: 'Token lease batch for hot keys',
        value:
          '100 tokens per lease, per gateway instance; one lease takes from both rules at once and expires after 2 seconds unused',
      },
      { label: 'Gateway instances', value: '30' },
    ],
    steps: [
      {
        id: 'ops',
        prompt: 'How many bucket operations per second does the counter store execute at peak?',
        unit: 'operations/second',
        expected: 40000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '20,000 requests/second × 2 rules = **40,000 operations/second**. (Evaluating both rules in one script call halves the round trips, not the bucket updates.)',
      },
      {
        id: 'memory',
        prompt: 'How much memory do the live bucket entries need?',
        unit: 'MB',
        expected: 120,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '1,000,000 entries × 120 bytes = 120,000,000 bytes ≈ **120 MB**. Memory is not a constraint; a single small node holds it many times over.',
      },
      {
        id: 'bandwidth',
        prompt: 'How much network throughput does this traffic generate between the gateways and the store?',
        unit: 'Mbit/s',
        expected: 96,
        fullWithinPct: 15,
        partialWithinFactor: 2,
        worked:
          '40,000 operations/second × 300 bytes = 12,000,000 bytes/second = 12 MB/s × 8 ≈ **96 Mbit/s**. Comfortably within a 10 Gbit/s link, but worth knowing before placing the store in another availability zone.',
      },
      {
        id: 'busiest-shard',
        prompt:
          "The partner's buckets live on one shard and the rest of the traffic is spread evenly over the shards. How many bucket operations per second does the busiest shard receive at normal peak?",
        unit: 'operations/second',
        expected: 20000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          'The partner: 5,000 requests/second × 2 rules = 10,000 operations/second, all on one shard. The rest: (20,000 − 5,000) × 2 = 30,000 operations/second over 3 shards = 10,000 each. The busiest shard receives 10,000 + 10,000 = **20,000 operations/second**, against an average of 40,000 ÷ 3 ≈ 13,333: one and a half times the average while average utilisation looks healthy.',
      },
      {
        id: 'lease-ops',
        prompt:
          'With token leasing for the largest partner key, how many store operations per second does that key cause at normal peak?',
        unit: 'operations/second',
        expected: 50,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          "5,000 requests/second ÷ 100 tokens per lease = **50 lease operations/second**, since one lease covers both rules, instead of 10,000 bucket operations. The partner's shard drops back to about the average.",
      },
      {
        id: 'lease-burst',
        prompt:
          "Leased tokens are taken from the bucket when an instance leases them but spent later. In the worst case, how many of the partner's requests can be admitted in one instant from tokens already held by gateway instances?",
        unit: 'requests',
        expected: 3000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          "30 instances × 100 leased tokens = **3,000 requests**, exactly the bucket's burst, which also bounds what can be leased at once. The bucket's accounting is never exceeded; what changes is timing: 0.6 seconds of traffic at 5,000 requests/second can arrive at once, and tokens held by instances that see no partner traffic are wasted until their lease expires. Acceptable for protecting capacity, not for a contractual quota.",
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
        "One extra network round trip per request and a new critical dependency. Accuracy is approximate during Redis failover. Limiter logic is coupled to the gateway's release cycle.",
    },
    {
      id: 'limiter-service',
      title: 'Dedicated rate-limit service',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'API clients', pos: [0, 160] },
          {
            id: 'gw',
            kind: 'api-gateway',
            label: 'API gateway / service mesh proxies',
            instances: 30,
            pos: [240, 160],
          },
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
        "Requests are decided locally with no network call, and a store outage is survivable for the length of a lease. Held tokens can be spent faster than the rate allows, up to the bucket's burst size, and unused leased tokens are wasted on idle instances until their lease expires.",
    },
  ],

  checks: [
    {
      id: 'shared-store',
      title: 'A shared store holds the counters',
      check: { t: 'count', sel: { kind: ['redis', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale: "With counters only in each instance's memory, a client can spend its full limit on every instance.",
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
      check: {
        t: 'all-paths-through',
        from: { kind: 'client' },
        to: { kind: 'service' },
        through: { kind: 'api-gateway' },
      },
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
      rationale:
        'The limiter sits on every request path, so a single instance is a single point of failure for the whole API.',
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
      rationale:
        'Without rejection and fail-open metrics, nobody notices a rule that blocks a legitimate client or a limiter that has stopped limiting.',
    },
  ],

  injections: [
    {
      id: 'redis-down',
      kind: 'redis-unavailable',
      narrative:
        'The Redis deployment that holds the counters becomes unreachable from all gateway instances. This deployment had not yet applied the few-millisecond store timeout and circuit breaker that the reference requires, so connection attempts hang until they time out.',
      ask: 'What do clients experience in your design right now? Change the design, or explain why it already copes, and say which limits you would let fail open and which closed.',
      reference:
        'Without a tight timeout, every request waits on Redis and the whole API slows or stops: the limiter has become the outage. The design needs:\n\n1. A **timeout of a few milliseconds** on the store call and a **circuit breaker**, so the failure is detected once and not paid for on every request.\n2. A configured **fail mode per rule**: fail open for noisy-neighbour limits; fail closed, or better a strict local fallback, for security-sensitive limits such as login attempts.\n3. Preferably a **degraded local mode**: each instance enforces its share of the limit in memory until the store returns.\n4. An **alert** on fail-open activation, because protection is off.',
      rubric: [
        {
          id: 'timeout',
          text: 'Bounds the store call with a short timeout and a circuit breaker',
          weight: 3,
          level: 'must',
        },
        {
          id: 'per-rule',
          text: 'Chooses fail-open or fail-closed per rule according to what it protects',
          weight: 2,
          level: 'senior',
        },
        { id: 'local', text: 'Falls back to local per-instance limits', weight: 2, level: 'staff' },
        { id: 'alert', text: 'Makes the degraded state visible to operators', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        {
          text: 'Retry the Redis call a few times before deciding',
          why: 'Retries multiply latency on the hot path and add load to a store that is already failing.',
        },
        {
          text: 'Fail closed for everything to be safe',
          why: 'That converts a limiter outage into a complete API outage, which is usually far worse than a period without limits.',
        },
      ],
      studio: {
        initialState:
          'Thirty gateway instances call a three-shard Redis Cluster once per request through a Lua token-bucket script. The deployment has not yet applied the few-millisecond store timeout and circuit breaker that the reference requires: store calls have no explicit timeout beyond the client library default.',
        trigger:
          "The Redis deployment becomes unreachable; connection attempts hang until the library's default timeout.",
        symptoms:
          "- API latency rises to the client library's connect timeout on every request.\n- Gateway threads or event-loop slots are occupied waiting; the gateway starts timing out its own clients.\n- Backends see falling traffic although clients are sending as before.",
        components: ['API gateway limiter filter', 'Redis Cluster', 'Rules service', 'Backend services'],
        reasoning:
          'Hypotheses: a slow backend, an overloaded gateway, or a waiting limiter. Backends receiving less traffic while gateway latency equals the connect timeout points at the limiter. The invariant at risk is "the limiter adds bounded latency"; its enforcing mechanism, the store timeout and breaker, had not been applied in this deployment yet.',
        mitigation:
          "Set a store timeout of a few milliseconds and open a circuit breaker so the failure is paid once; apply each rule's fail mode and alert on fail-open.",
        correction:
          'Per-rule fail modes with a local fallback of limit divided by instance count, a breaker with half-open probing, and a game-day test that makes Redis unreachable and checks API latency.',
        tradeoffs:
          'Fail-open removes protection exactly when something is already wrong; fail-closed turns a limiter outage into an API outage; local limits are approximate and drift as the fleet scales.',
      },
    },
    {
      id: 'ten-x',
      kind: 'traffic-10x',
      narrative:
        'A marketing event multiplies traffic tenfold to 200,000 requests per second. A quarter of it comes from one large partner using a single API key.',
      ask: "Which component saturates first? Adapt the design, and deal specifically with the partner's key.",
      reference:
        'The gateway tier scales out. The counter store now receives 400,000 bucket operations per second, beyond what a few shards handle comfortably, and 100,000 of those hit **one key**, which sharding cannot spread.\n\n- Add shards for the general load.\n- For the hot key, switch to **token leasing**: each gateway instance takes a batch of tokens and decides locally, cutting store operations for that key by orders of magnitude at a small cost in accuracy.\n- Evaluate both rules in one script call and use pipelining to keep round trips minimal.\n- Check that rejecting is cheap: at this volume even the 429 path needs to avoid extra work.',
      rubric: [
        {
          id: 'store-first',
          text: 'Identifies the counter store, not the gateways, as the first bottleneck',
          weight: 2,
          level: 'must',
        },
        {
          id: 'hot-key',
          text: 'Recognises that a single hot key is not helped by sharding',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'leasing',
          text: 'Proposes local leasing or batching and states the accuracy trade-off',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Add more Redis shards and nothing else',
          why: "The partner's bucket lives on one shard. More shards do not divide the load of a single key.",
        },
        {
          text: "Raise the partner's limit so fewer requests are rejected",
          why: 'Every request still performs a bucket operation whether it is allowed or rejected, so store load is unchanged.',
        },
      ],
      studio: {
        initialState:
          'The base design at 20,000 requests per second, three Redis shards, the partner key handled like any other key.',
        trigger: 'Traffic rises tenfold to 200,000 requests per second, a quarter of it from one partner key.',
        symptoms:
          '- One Redis shard reaches full CPU while the others have headroom.\n- Limiter latency rises for every client whose keys live on that shard.\n- The partner sees a mix of 429s and timeouts.',
        components: ['API gateways', 'Redis shard holding the partner key', 'Other Redis shards', 'Partner client'],
        reasoning:
          'Uneven shard load with one key dominating rules out general under-provisioning. The hot key cannot be split by adding shards; the work per request must shrink for that key. The partner is one tenant whose buckets share one slot, so the unit that cannot be split is the tenant.',
        mitigation:
          'Switch the partner key to token leasing and evaluate both rules in one script call; add shards for the general load.',
        correction:
          'Detect hot keys automatically from per-key operation counts and lease for them by policy; document, per leased key, the burst that held leases allow.',
        tradeoffs:
          "Leasing lets held tokens be spent in a burst, up to the bucket's burst size, and wastes tokens on idle instances; it suits capacity protection, not contractual quotas.",
      },
    },
    {
      id: 'partition',
      kind: 'network-partition',
      narrative:
        'A network partition isolates one availability zone. A third of the gateway instances can still receive client traffic but cannot reach the Redis primary, which is in another zone.',
      ask: 'Describe the behaviour on each side of the partition and whether a client can now exceed its limit.',
      reference:
        'Gateways on the majority side continue normally. Gateways on the isolated side see the store as unavailable and apply their fail mode. If they fail open, clients routed there are unlimited; if they use local fallback, each instance enforces its share and the global limit is exceeded only moderately.\n\nRedis Cluster promotes a replica only with the agreement of a majority of primaries, and a primary cut off from the majority stops accepting writes after the node timeout, so an isolated zone without primaries cannot elect its own. What can still happen: writes acknowledged by a primary just before it is failed over are lost, because replication is asynchronous; and a setup without such a quorum (a misconfigured failover manager, or a manual promotion) can briefly have **two primaries** whose counts diverge. For rate limiting both are tolerable; say so explicitly, and contrast it with a use case such as distributed locking where they would not be.\n\nOperationally, the load balancer should stop routing to gateways that cannot reach their dependencies, which a readiness check that includes store reachability would achieve, with care not to drain the whole fleet when the store itself is down.',
      rubric: [
        { id: 'both-sides', text: 'Describes behaviour on both sides of the partition', weight: 2, level: 'must' },
        {
          id: 'over-limit',
          text: 'States whether and by how much the limit can be exceeded',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'split-brain',
          text: 'Considers divergent counters after a promotion and judges it acceptable for this use case',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Make the gateways refuse traffic whenever Redis is unreachable',
          why: 'Reasonable for one zone, catastrophic when the store itself is down, because every instance then leaves the load balancer at once.',
        },
      ],
      studio: {
        initialState:
          'Gateways in three availability zones; the Redis primaries are in zone A with replicas in zones B and C.',
        trigger:
          'A partition isolates zone C. Its gateways still receive client traffic but cannot reach the primaries.',
        symptoms:
          '- A third of gateway instances report breaker open and fail-open activations.\n- Clients routed to zone C are not limited, or are limited only locally.\n- Zone C holds no primaries, so nothing is promoted there; if a primary is failed over later, its last unreplicated decrements are lost.',
        components: [
          'Gateways in zone C',
          'Gateways in zones A and B',
          'Redis primaries',
          'Redis replica in zone C',
          'Load balancer',
        ],
        reasoning:
          "Fail-open activations confined to one zone point at reachability, not at the store. For capacity protection, approximate counts are tolerable for the partition's duration; the same divergence would be unacceptable for a lock or a contractual quota.",
        mitigation:
          'Use the local fallback in zone C, and take zone C gateways out of rotation only if the rest of the fleet can carry the load.',
        correction:
          'A readiness check that includes store reachability, guarded so that a store-wide outage does not drain every gateway at once.',
        tradeoffs:
          'Draining an isolated zone protects limits and removes capacity; keeping it in rotation keeps capacity and over-admits.',
      },
    },
    {
      id: 'rule-rollout',
      kind: 'partial-deployment',
      narrative:
        "The platform is moving from per-key limits to hierarchical per-tenant limits. Rule set version 42 introduces tenant buckets (`{tenant:t}`) and lowers per-key limits, since keys now share a tenant allowance. The rules service publishes it; 18 gateway instances pick it up within a minute, 12 keep version 41 because their rule poller is stuck on an expired certificate. Version 42 also contains a typo: a large partner's tenant limit is 50 per second instead of 5,000.",
      ask: 'What do clients experience during the mixed state and because of the typo? How should a change of rate-limit policy be rolled out, verified and rolled back?',
      reference:
        "**Mixed versions.** A request is limited by whichever version its gateway holds. On version 42 gateways the partner hits the 50-per-second tenant bucket; on version 41 gateways it is limited only by the old, higher per-key limits, so its effective limit depends on routing. Other clients are, for the same reason, limited against two different key schemes and can briefly get more than either version intends.\n\n**The typo** rejects almost all of the partner's traffic on 18 of 30 instances. Nothing in the limiter is broken: it is enforcing a wrong rule.\n\n**A safer rollout of policy:**\n\n- **Versioned rule sets**, validated before publication (bounds per plan, no tenant below its keys' sum without an explicit flag) and **reviewed** like code.\n- **Shadow mode:** gateways evaluate the new version alongside the old and count would-be rejections per client without enforcing them. A jump for one client is visible before anyone is blocked.\n- **Canary** to a few instances, then a fraction of traffic, with automatic rollback when the rejection rate for any top client changes sharply.\n- **Every gateway reports the version it enforces**; an alert fires when instances disagree for longer than the propagation objective. A stuck poller is found by that metric, not by a customer.\n- During the transition both key schemes can be counted, so a client is not limited twice by mistake or not at all.\n\n**Rollback** is publishing the rules of version 41 again, as version 43, since pollers accept only newer versions. It restores enforcement but not the partner's rejected requests: those are lost or retried by the client, and the support conversation still has to happen.",
      rubric: [
        {
          id: 'mixed-state',
          text: 'Explains that each request is limited by the version its gateway holds and what that means for the partner and others',
          weight: 2,
          level: 'must',
        },
        {
          id: 'wrong-rule',
          text: 'Recognises that a correct limiter enforcing a wrong rule needs its own safeguards',
          weight: 2,
          level: 'must',
        },
        {
          id: 'shadow-canary',
          text: 'Rolls out policy with validation, shadow evaluation and a canary with automatic rollback',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'version-visible',
          text: 'Makes the enforced rule version visible per instance and alerts on disagreement',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'rollback-limits',
          text: 'States what rollback restores and what it cannot undo',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Push rules to all gateways at the same instant so there is no mixed state',
          why: 'There is no such instant across 30 instances, and a stuck poller shows that some will be left behind. A design has to tolerate the mixed state and make it visible.',
        },
        {
          text: "Fix the typo by raising the partner's per-key limits",
          why: 'The tenant bucket still caps every key at 50 per second. Fixing the symptom at the wrong level of the hierarchy leaves the rule wrong.',
        },
        {
          text: 'Ship rule changes only with gateway deployments',
          why: 'It makes every limit change wait for a release and couples policy to code; operators lose the ability to react to abuse within minutes.',
        },
      ],
      studio: {
        initialState:
          'Thirty gateways enforce rule set version 41, polled from the rules service every 30 seconds and cached in memory.',
        trigger:
          'Version 42, with tenant buckets, lower per-key limits and a typo for one partner, is published; 12 instances fail to fetch it.',
        symptoms:
          "- The partner's 429 rate jumps from near zero to about 60% of its requests.\n- The rejection rate differs by gateway instance for the same client.\n- The rule-version metric shows two versions in service.",
        components: [
          'Rules service',
          'Rule pollers on the gateways',
          'Gateway limiter filter',
          'Redis',
          'Partner client',
        ],
        reasoning:
          "Rejections that depend on the instance point at configuration, not at load. A 60% rejection rate matching the share of instances on the new version, for one client only, isolates the cause to that client's rule in version 42.",
        mitigation:
          'Publish the rules of version 41 again as version 43, fix the stuck pollers, and tell the partner what happened.',
        correction:
          'Rule validation before publication, shadow evaluation and canary with automatic rollback, and an alert on rule-version disagreement.',
        tradeoffs:
          'Shadowing doubles evaluation work during a rollout; canaries make policy changes take minutes instead of seconds, which matters when blocking an attacker.',
      },
    },
  ],

  followUps: [
    {
      prompt:
        'How would the design change if the limit were a billing quota, for example exactly 1,000,000 calls per month?',
      difficulty: 'advanced',
      keyPoints: [
        'Approximate counting is no longer acceptable; the counter becomes a system of record',
        'Use a durable store with synchronous replication, or meter asynchronously from the request log and enforce with a small tolerance',
        'Separate "protect capacity" (fast, approximate) from "meter usage" (durable, exact)',
        'Fail-open is now a revenue decision, not only a technical one',
      ],
    },
    {
      prompt: "Why not use the gateway's clock for token refill, and what do you use instead?",
      difficulty: 'expert',
      keyPoints: [
        'Clocks differ between instances, so two gateways compute different refills for the same bucket',
        'A gateway with a clock ahead grants extra tokens; one behind withholds them',
        'Take the time inside the Redis script (TIME) so a single clock governs each bucket',
        'Be aware of script replication semantics for non-deterministic commands in older Redis versions',
      ],
    },
    {
      prompt:
        'You built the rate-limiter project. Which parts of this design does it already give you, and what would still have to be designed for production at this scale?',
      difficulty: 'intermediate',
      keyPoints: [
        'The project gives an atomic token bucket in one Lua script, exact refill, expiry of idle buckets, a defined clock (Redis TIME), and a fail-open or fail-closed policy with metrics, against one Redis primary',
        'Still to design: Redis Cluster key placement and hash tags for multi-level buckets, rule distribution and versioning, hierarchical tenant limits, hot-key leasing, regional enforcement, and the gateway integration',
        "The project's tests show correctness for one primary and an agreed clock; failover, replication loss and partitions are reasoned about here, not executed there",
        'Completing the project shows the mechanism works; it does not show the learner can operate a fleet-wide limiter',
      ],
    },
    {
      prompt:
        'A second region is opening next year. A partner\'s contract says "1,000 requests per second". How would you enforce that across both regions?',
      difficulty: 'expert',
      keyPoints: [
        "First clarify whether the limit protects each region's capacity or is a global contractual figure",
        'Per-region budgets (for example 500 each, or weighted by traffic) are simple and need no cross-region traffic; a client whose traffic shifts to one region is limited early',
        "Global counting with asynchronous exchange of usage allows over-admission of about one exchange interval's traffic per region; a synchronous cross-region call per request breaks the latency budget",
        'Routing each client to a home region that owns its counters gives exact limits at the cost of extra latency for traffic from the other region and a failover plan for the home region',
        'For a contractual figure, meter durably from request logs and settle overages after the fact rather than making the hot path exact',
      ],
    },
    {
      prompt:
        "Before launch, an operations lead asks you to walk through the limiter's operational readiness. Answer the questions they will ask.",
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means limiter check latency within budget, store error rate near zero, no fail-open activations, and every gateway on the current rule version',
        "Safe to degrade: accuracy during failover and partitions, local fallback limits; never violated: limiter latency unbounded, one client consuming another's allowance, rejected requests reaching backends",
        'Most important failures: a slow store, a hot key, a wrong rule, a stuck rule poller',
        'Access: rule changes are privileged, reviewed and audited; the store is internal, authenticated and encrypted in transit',
        'Recovery: counters are disposable and rebuild themselves; rules are recovered from the rules database and its history',
        'Rollout: rule changes shadowed and canaried; limiter code changes canaried by gateway instance',
        "Cost is dominated by the store's operation rate and the extra hop per request; a managed gateway's throttling or local limits are the cheaper alternatives to compare against",
      ],
    },
  ],
  references: [
    {
      title: 'Redis glossary: Rate limiting',
      url: 'https://redis.io/glossary/rate-limiting/',
      kind: 'article',
    },
    {
      title: 'IETF draft: RateLimit header fields for HTTP',
      url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/',
      kind: 'spec',
    },
    {
      title: 'RFC 6585: Additional HTTP Status Codes (429 Too Many Requests)',
      url: 'https://www.rfc-editor.org/rfc/rfc6585',
      kind: 'spec',
    },
    {
      title: 'Envoy documentation: Global rate limiting',
      url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_features/global_rate_limiting',
      kind: 'official',
    },
  ],
  studio: {
    statements: [
      {
        id: 'per-client-limits',
        kind: 'requirement',
        category: 'behaviour',
        text: "Apply limits per authenticated client and endpoint group, and per tenant across all of the tenant's keys.",
      },
      {
        id: 'reject-contract',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Reject over-limit requests with HTTP 429 and retry timing, before any backend work is done.',
      },
      {
        id: 'latency-budget',
        kind: 'requirement',
        category: 'latency',
        text: 'The check adds at most about 2 ms at p99 to a request.',
      },
      {
        id: 'not-an-outage',
        kind: 'requirement',
        category: 'availability',
        text: 'A failure of the limiter must not become a full outage of the API.',
      },
      {
        id: 'rules-at-runtime',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Operators change rules at runtime, without redeploying. An emergency change to one named client or key (a block or a lower limit, with an automatic expiry) takes effect within about a minute; other changes go through a staged rollout that takes longer.',
      },
      {
        id: 'no-billing',
        kind: 'exclusion',
        category: 'behaviour',
        text: 'Billing-grade metering and network-layer DDoS protection are out of scope.',
      },
      {
        id: 'traffic',
        kind: 'assumption',
        category: 'traffic',
        text: '20,000 requests per second at peak, about 1 million active limit keys per minute, two rules per request, 30 gateway instances.',
      },
      {
        id: 'skew',
        kind: 'assumption',
        category: 'traffic',
        text: 'A handful of large partners produce a large share of the traffic; the largest sends about 5,000 requests per second at normal peak.',
      },
      {
        id: 'contractual-unclear',
        kind: 'assumption',
        category: 'consistency',
        text: "Unresolved: product has not said whether any limit is contractual. Until they decide, this design treats limits as approximate unless a rule is marked as a security or cost control (login attempts, cost ceilings); if a paid plan's quota turns out to be contractual, it is metered elsewhere (see the exclusion).",
      },
      {
        id: 'regions-unclear',
        kind: 'assumption',
        category: 'availability',
        text: "Unresolved: a second region opens next year, and nobody has decided whether a client's limit applies per region or globally.",
      },
      {
        id: 'existing-gateway',
        kind: 'constraint',
        category: 'other',
        text: 'The platform already runs its own gateway tier and a Redis deployment; a managed gateway or a dedicated limiter service would be a migration from them.',
      },
    ],
    invariants: [
      "One client's traffic never consumes another client's allowance. Buckets are keyed on the authenticated identity, or on the address seen by the trusted proxy for anonymous traffic, never on client-supplied headers.",
      "While one primary owns a bucket, the bucket never admits more than its policy. Refill and take are one atomic script on the shard that owns the key, using the store's clock with elapsed time clamped at zero (a promoted replica's clock may differ), and a multi-level check takes tokens from every level or from none. A failover can lose recent decrements; fail modes and leases are the other, stated, exceptions.",
      'A request is judged by one complete rule set version. Rule sets are versioned and published whole, and each gateway reports the version it enforces.',
      "The limiter adds bounded latency. Every store call has a timeout of a few milliseconds and a circuit breaker, after which the rule's configured fail mode applies.",
      'Rejected requests cost the backends nothing. Enforcement runs in the gateway before routing.',
      'Fail-open is never silent. Every decision made without the store is counted and alerts.',
    ],
    workflows: [
      {
        title: 'Checking a request against hierarchical limits',
        steps: [
          'The gateway applies a coarse per-address limit in local memory (approximate, no store call), then authenticates the request and resolves the API key to its tenant.',
          'It selects the applicable rules from its cached rule set (tenant, key, endpoint group) and notes the version.',
          "It calls one script on the shard that holds the tenant's buckets (hash tag `{tenant:t}`, where `t` is the tenant id; only the text between the braces decides the slot), passing every bucket and the cost.",
          "The script refills each bucket from the store's clock and takes the cost from all of them only if each holds enough; otherwise it takes nothing.",
          'On success the gateway forwards the request with `RateLimit` header fields; on rejection it answers 429 with the largest retry time among the failing buckets.',
        ],
      },
      {
        title: 'Changing a rate-limit policy',
        steps: [
          'An operator edits a rule; the change is validated against bounds and reviewed, and the edit is audited.',
          'The rules service publishes the new rule set as version n+1.',
          'Gateways evaluate version n+1 in shadow next to version n and count would-be rejections per client without enforcing them.',
          "If no top client's would-be rejection rate changes beyond a threshold, version n+1 is enforced on a canary set of instances, then everywhere.",
          'Each gateway reports its enforced version; rollback publishes the rules of version n again as version n+2, since pollers accept only newer versions.',
          'An emergency change targets one named client or key with an explicit, bounded value, needs a second confirmation, expires automatically (for example after 24 hours), skips shadow and canary, is enforced everywhere within a minute, and is reviewed afterwards. Tenant-wide or multi-client changes always take the staged path.',
        ],
      },
      {
        title: 'The counter store degrades',
        steps: [
          'Store calls start exceeding their timeout of a few milliseconds.',
          'The circuit breaker opens after a threshold of failures, so further requests do not wait on the store.',
          'Each rule applies its fail mode: open for noisy-neighbour limits, closed for login attempts, local for limits that need a bound (limit divided by instance count).',
          'Fail-open and local decisions are counted and alert operators.',
          'The breaker probes the store in a half-open state and closes when calls succeed; counters resume, and tokens consumed during the outage are not recovered.',
        ],
      },
      {
        title: 'Serving a hot key with leased tokens',
        steps: [
          'Per-key operation counts show a key above the hot-key threshold.',
          'Each gateway instance leases a batch of tokens for that key from the store and decides requests for it locally.',
          "When its batch runs out the instance leases the next one; if the store refuses, the key is limited, and the refused lease is remembered locally until the store's retry time, so over-limit requests are rejected without a store call; if the store is unreachable, the rule's fail mode applies and no new lease is taken while the breaker is open.",
          "Leased tokens are taken from the bucket when leased, so the bucket's accounting holds; what changes is timing. Held tokens can be spent at once, bounded by the bucket's burst, and tokens on idle instances are wasted until their lease expires. Both are documented per leased key.",
        ],
      },
    ],
    decisions: [
      {
        id: 'enforcement-point',
        topic: 'Where limits are enforced and how instances share state',
        considerations:
          "The forces are a 2 ms budget on every request, limits that must hold across 30 instances, several teams with their own services, and a limiter that must not become the outage.\n\nAlternatives a sound record weighs:\n\n- **A filter in the gateway with a shared store.** One extra round trip, consistent limits across the fleet, coupled to the gateway's release cycle.\n- **A dedicated rate-limit service** called by gateways and sidecars. One implementation for many enforcement points, at the cost of a second hop and another service to keep available.\n- **Local limits only** (limit divided by instance count). No infrastructure; accuracy drifts as the fleet scales or traffic is uneven.\n- **A managed gateway's built-in throttling.** Least to operate, when its granularity and observability are enough.\n\n**Reversibility:** moving from a filter to a service is a contained change if the check interface is a single call. **Validate** by measuring p99 limiter latency under load and with the store degraded. **Reconsider** when several enforcement points in different technologies need the same rules.",
        rubric: [
          {
            id: 'fits-budget',
            text: 'Shows that the chosen enforcement point fits the latency budget and survives the store degrading',
            weight: 3,
            level: 'must',
          },
          {
            id: 'consistency-source',
            text: 'States where consistency across instances comes from',
            weight: 2,
            level: 'must',
          },
          {
            id: 'simpler-considered',
            text: 'Weighs a simpler option (local or managed) and says when it would suffice',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'algorithm-and-atomicity',
        topic: 'The counting algorithm, its atomicity and its clock',
        considerations:
          "The forces are bursts that clients legitimately make, limits that are usually approximate, memory that must stay bounded, and instances whose clocks disagree.\n\nA sound record weighs:\n\n- **Token bucket:** allows bursts up to a size, two fields per key.\n- **Fixed window counter:** cheapest; up to twice the limit across a window boundary.\n- **Sliding window counter:** a close approximation with two counters, no bursts.\n- **Sliding window log:** exact, memory grows with the rate.\n\nWhatever the choice, refill and take must be one atomic operation in the store, and time must come from one clock (the store's). **Validate** with concurrent clients in a test against a real store. **Reconsider** the algorithm if clients complain about bursts being rejected, or about boundary spikes.",
        rubric: [
          {
            id: 'burst-behaviour',
            text: 'Chooses an algorithm by its burst and boundary behaviour against the requirements',
            weight: 2,
            level: 'must',
          },
          {
            id: 'atomic-clock',
            text: 'Makes the read-modify-write atomic and uses one clock',
            weight: 3,
            level: 'must',
          },
          {
            id: 'multi-level',
            text: 'Handles several levels of limit in one atomic step, including key placement in a cluster',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'failure-mode',
        topic: 'What each limit does when the counter store is slow or unavailable',
        considerations:
          "The forces are limits that protect different things (shared capacity, login attempts, cost ceilings), a store that can be slow rather than down, and an API whose availability matters more than any single limit.\n\nA sound record weighs fail open, fail closed and a local fallback **per rule**, the timeout and breaker that detect the failure, and how operators learn that protection is off.\n\n**Reversibility:** fail modes are configuration and easy to change; the timeout and breaker are code. **Validate** with a game day that makes the store unreachable and slow. **Reconsider** a rule's mode when the cost of over-admission or of rejecting legitimate traffic changes.",
        rubric: [
          {
            id: 'per-purpose',
            text: "Ties each rule's fail mode to what it protects",
            weight: 3,
            level: 'must',
          },
          {
            id: 'slow-store',
            text: 'Treats a slow store as worse than a dead one and bounds it',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'visible-degraded',
            text: 'Makes degraded decisions visible to operators',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'rule-distribution',
        topic: 'How rules reach the gateways and how a policy change is rolled out',
        considerations:
          'The forces are operators who must react to abuse within minutes, rule mistakes that can block a partner, and a fleet that never updates all at once.\n\nA sound record weighs:\n\n- **Polling a rules service** with local caching: simple, bounded staleness, a stuck poller is silent unless the version is reported.\n- **Push** (streaming updates): faster, needs reconnection and catch-up logic.\n- **Rules bundled with deployments:** reviewable, slow to change, couples policy to code.\n\nWhatever the transport, rule sets should be versioned and validated, shadowed and canaried, and each instance should report what it enforces. A separate emergency path can skip shadowing and canaries when it is restricted to one named client or key, with a bounded value, a second confirmation and an automatic expiry, and is reviewed afterwards. A lowered limit is exactly the kind of mistake staging catches (the rule-rollout typo was one), so the path trades safety for speed and is kept narrow. **Validate** by publishing a deliberately wrong rule in shadow and checking it is caught. **Reconsider** push when one minute of staleness is too slow for abuse response.',
        rubric: [
          {
            id: 'versioned-whole',
            text: 'Publishes rule sets as whole versions and reports the version per instance',
            weight: 2,
            level: 'must',
          },
          {
            id: 'safe-rollout',
            text: 'Validates, shadows and canaries a policy change, with rollback',
            weight: 3,
            level: 'senior',
          },
          {
            id: 'staleness-bound',
            text: 'States the propagation time and what happens in the mixed state',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'regional-limits',
        topic: 'How limits are enforced when traffic is served from several regions',
        considerations:
          "The forces are a 2 ms budget that rules out a cross-region call per request, clients whose traffic may move between regions, and limits that protect either regional capacity or a global contract.\n\nA sound record weighs per-region budgets, global counting with asynchronous exchange (and its over-admission bound), and a home region per client (exact, but with cross-region latency for some traffic and a failover plan). Contractual quotas are often better metered durably and settled afterwards.\n\n**Reversibility:** per-region budgets are easy to start with and to change. **Validate** by replaying traffic that shifts between regions. **Reconsider** when a client's traffic is routinely split unevenly and early limiting causes complaints.",
        rubric: [
          {
            id: 'purpose-of-limit',
            text: 'Starts from whether the limit protects regional capacity or a global figure',
            weight: 2,
            level: 'must',
          },
          {
            id: 'bound-stated',
            text: 'States the over- or under-admission of the chosen approach',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'no-sync-cross-region',
            text: 'Avoids a synchronous cross-region call on the request path, or justifies it',
            weight: 2,
            level: 'senior',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-purpose-first',
        text: 'Accuracy and fail mode are derived, rule by rule, from what each limit protects, and contractual limits are treated differently from capacity protection',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-identity',
        text: 'Limits are keyed on verified identity, nested per tenant, key and endpoint group, with tokens taken from all levels or none',
        weight: 2,
        level: 'must',
      },
      {
        id: 'j-not-the-outage',
        text: 'The limiter has a bounded cost on every request and a defined behaviour when its store is slow or gone, so it never becomes the outage',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-hot-and-regional',
        text: 'Hot keys and multiple regions are handled with a stated bound on over-admission rather than ignored',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-observable-policy',
        text: 'Operators can see rejections per rule and client, fail-open activations and the rule version on each instance, and policy changes are rolled out safely',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-simplest',
        text: 'The design chooses the simplest mechanism that meets the stated accuracy (local or managed limits where they suffice) and says what would justify the shared store',
        weight: 2,
        level: 'staff',
      },
    ],
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references', 'rubric'],
    fingerprint: '72e27cd75c463403',
    limitations:
      'Part 7A enrichment. An independent model read the whole design against primary docs (Redis scripting, Cluster spec, WAIT, IETF RateLimit draft -12, RFC 6585), recomputed the capacity steps and re-checked its fixes. The header draft may change. Atomicity reproduced (docs/verification/part7a); refill, Cluster and failover are reasoned. Cross-design pass fixes verified. No human review.',
  },
})
