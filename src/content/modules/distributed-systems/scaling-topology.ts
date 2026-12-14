import { code, defineQuestions } from '@/content/define'

export default defineQuestions('distributed-systems', 'scaling-topology', [
  {
    id: 'distsys-scaling-001',
    tags: ['sharding', 'hash-partitioning', 'rebalancing', 'consistent-hashing'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Keys that change owner when a modulo-sharded cluster grows',
    prompt:
      'A cache cluster assigns each key to node `hash(key) % N`. The program below models this with keys whose hashes are the integers 0 to 999,999, and counts the share of keys whose owner changes when the cluster grows.\n\nWhat does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def moved_share(keys, old_n, new_n):
              moved = sum(1 for k in keys if k % old_n != k % new_n)
              return moved / len(keys)


          keys = range(1_000_000)
          print(f"4 -> 5 nodes: {moved_share(keys, 4, 5):.0%} of keys move")
          print(f"4 -> 8 nodes: {moved_share(keys, 4, 8):.0%} of keys move")
        `,
        expectedOutput: '4 -> 5 nodes: 80% of keys move\n4 -> 8 nodes: 50% of keys move\n',
      },
    ],
    options: [
      {
        id: 'eighty-fifty',
        text: '`4 -> 5 nodes: 80% of keys move` and `4 -> 8 nodes: 50% of keys move`',
        rationale:
          'Correct. A key keeps its owner only when `k % 4 == k % 5`, which holds for 4 of every 20 consecutive integers (0 to 3). Going from 4 to 8, a key stays when `k % 8 < 4`, which is half of them.',
      },
      {
        id: 'twenty-fifty',
        text: '`4 -> 5 nodes: 20% of keys move` and `4 -> 8 nodes: 50% of keys move`',
        rationale:
          '20% is the minimum that must move to give the fifth node its fair share, and it is what consistent hashing achieves. Modulo placement does far worse because nearly every residue changes when the divisor changes.',
      },
      {
        id: 'eighty-hundred',
        text: '`4 -> 5 nodes: 80% of keys move` and `4 -> 8 nodes: 100% of keys move`',
        rationale:
          'Doubling the divisor keeps every key whose residue modulo 8 is below 4 on the same node, so half the keys stay where they were.',
      },
      {
        id: 'twentyfive-fifty',
        text: '`4 -> 5 nodes: 25% of keys move` and `4 -> 8 nodes: 50% of keys move`',
        rationale:
          'This assumes only the keys of one old node move. With modulo placement keys move between all old nodes as well as to the new one.',
      },
      {
        id: 'twenty-hundred',
        text: '`4 -> 5 nodes: 20% of keys move` and `4 -> 8 nodes: 100% of keys move`',
        rationale:
          'Both numbers are wrong: modulo placement moves 80% when adding one node, and only half the keys when the node count doubles.',
      },
    ],
    answer: 'eighty-fifty',
    explanation:
      'With modulo placement the owner of a key is a function of N itself, so changing N reshuffles almost everything.\n\n**4 to 5 nodes.** The pair `(k % 4, k % 5)` repeats every 20 integers. Within one period the residues are equal only for k = 0, 1, 2, 3. So 4 of 20 keys stay and **80% move**, although the new node should receive only 20% of the keys. Old nodes swap keys among themselves for no benefit.\n\n**4 to 8 nodes.** `k % 4` equals `k % 8` exactly when `k % 8` is 0 to 3. Half the keys stay and **50% move**. That is also the minimum, because the four new nodes must take half of the data. Doubling is the one change for which modulo placement is optimal, which is why some systems only ever split partitions in two.\n\n**Consistent hashing** maps keys and nodes onto the same ring and gives each key to the next node clockwise. Adding a node moves only the keys on the arc it takes over, about 1/N of the total, and only from its neighbours. With several virtual nodes per server that share is taken roughly evenly from all existing servers.\n\nFor a cache the 80% figure is a hit-rate collapse: after adding one node, four out of five lookups miss and go to the database at the same moment.',
    productionImplications:
      'Before adding capacity to a sharded cache or store, find out how keys are placed. With modulo placement an innocent scale-out produces a near-total cache miss storm, and for a datastore a migration of most of the data. Remedies are consistent hashing or rendezvous hashing for caches, and a fixed, large number of logical partitions mapped to nodes through a table for datastores (as Kafka partitions, Redis Cluster hash slots and Cassandra token ranges do), so that scaling moves whole partitions instead of rehashing keys. Watch the miss rate and the backing database load during any membership change.',
    misconceptions: [
      {
        claim: 'Adding one node to N nodes moves about 1/(N+1) of the keys whatever the placement scheme.',
        correction: 'That is the minimum. Modulo placement moves about N/(N+1) of them, here 80% instead of 20%.',
      },
      {
        claim: 'Consistent hashing gives an even load by itself.',
        correction:
          'With one position per node the arcs are uneven and a removed node hands its whole arc to one neighbour. Virtual nodes or weighted placement are needed for balance.',
      },
    ],
    modelAnswer:
      'It prints 80% and 50%. A key keeps its node only if its value modulo 4 equals its value modulo 5, and that is true for 4 out of every 20 integers, so 80% move, although the new node only needs 20% of the keys. Doubling to 8 is the friendly case: keys with a residue below 4 modulo 8 stay, so exactly half move, which is the minimum anyway. That is why I avoid modulo placement for anything that scales incrementally: I would use consistent or rendezvous hashing for a cache, or a fixed number of logical partitions mapped to nodes for a datastore, so that adding a node moves whole partitions.',
    followUps: [
      {
        prompt:
          'A cache tier uses modulo placement and must grow from 4 to 5 nodes during the day. What do you expect to see, and how would you make the change safely?',
        difficulty: 'intermediate',
        keyPoints: [
          'About 80% of lookups miss right after the change, and that load lands on the database at once',
          'Database latency and connection pools are the first casualties; the cache tier itself looks healthy',
          'Move to consistent hashing first, or warm the new layout by dual reading from old and new placement',
          'If neither is possible, grow by doubling or change capacity at the quietest time with request coalescing in front of the database',
        ],
      },
      {
        prompt:
          'Why do many datastores use a fixed number of logical partitions mapped to nodes instead of consistent hashing of keys directly?',
        difficulty: 'advanced',
        keyPoints: [
          'The key-to-partition function never changes, so keys are never rehashed; only partition ownership moves',
          'A partition is a natural unit of replication, copying, throttling and leadership',
          'The mapping table makes placement explicit, so operators can move hot partitions and weight nodes',
          'The partition count must be chosen large enough up front, or partitions must be split later',
        ],
      },
    ],
    prerequisites: ['Hash functions', 'Sharding'],
    versions: [],
    references: [
      {
        title: 'Consistent Hashing and Random Trees (Karger et al.)',
        kind: 'paper',
        locator: 'Proceedings of the 29th ACM Symposium on Theory of Computing, 1997',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Rebalancing Partitions: How not to do it: hash mod N',
      },
      {
        title: 'Redis documentation: Scale with Redis Cluster',
        url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/scaling/',
        kind: 'official',
      },
    ],
    hints: ['For 4 to 5, list `k % 4` and `k % 5` for k = 0 to 19 and count the matches.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'distsys-scaling-002',
    tags: ['load-balancing', 'least-outstanding-requests', 'power-of-two-choices', 'consistent-hashing', 'round-robin'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing a load-balancing policy for four situations',
    prompt: 'Match each situation with the load-balancing policy that fits it best. One policy is not used.',
    left: [
      {
        id: 'variable-latency',
        text: 'Request cost varies from 5 ms to 5 s and some backends are temporarily slow. New work should go to backends with the least work in progress.',
      },
      {
        id: 'cache-affinity',
        text: 'Each backend keeps a large in-memory cache of per-user data. Requests for one user should keep reaching the same backend, and adding a backend should move only a small share of users.',
      },
      {
        id: 'many-balancers',
        text: 'Hundreds of independent balancer instances each choose a backend using load information that is a few hundred milliseconds old. Sending everything to the backend that looked least loaded causes it to be swamped.',
      },
      {
        id: 'uniform',
        text: 'Backends are identical, requests are short and uniform, and nothing is cached per user. The simplest even spread is enough.',
      },
    ],
    right: [
      { id: 'least-request', text: 'Least outstanding requests (least connections)' },
      { id: 'ring-hash', text: 'Consistent hashing on the user id' },
      { id: 'p2c', text: 'Power of two random choices: sample two backends, pick the less loaded' },
      { id: 'round-robin', text: 'Round robin' },
      { id: 'ip-mod', text: 'Hash of the client IP address modulo the number of backends' },
    ],
    pairs: {
      'variable-latency': 'least-request',
      'cache-affinity': 'ring-hash',
      'many-balancers': 'p2c',
      uniform: 'round-robin',
    },
    explanation:
      '- **Least outstanding requests** reacts to what each backend is actually doing. When request cost varies widely, round robin keeps handing work to a backend that is stuck on slow requests; counting in-flight requests steers new work away from it.\n- **Consistent hashing on the user id** gives affinity, so the per-user cache stays warm, and when a backend is added only the users on the arc it takes over move, roughly 1/N of them.\n- **Power of two random choices** is the answer to stale load information shared by many balancers. If every balancer picks the global minimum, they all pick the same backend until their information refreshes (herding). Sampling two at random and taking the less loaded keeps most of the benefit of load awareness while spreading choices, and it needs no coordination.\n- **Round robin** is the right default when backends and requests are uniform: cheap, predictable and even.\n\n**Client IP modulo N** gives affinity of a sort, but it is the wrong fit for the cache case: changing N remaps most clients, and many users behind one NAT or proxy share an address, which skews load.',
    productionImplications:
      'The policy is a lever for tail latency, not only for averages. Least-request and power-of-two policies cut tail latency when backends degrade unevenly, which is the common case (garbage collection pauses, noisy neighbours, a cold instance after deployment). Affinity policies trade evenness for cache locality, so watch for hot keys that overload one backend, and add bounded-load variants or replication for hot users. Whatever the policy, newly started instances need a slow start or warm-up, or a least-request balancer will flood the instance that looks idle because it has just joined.',
    misconceptions: [
      {
        claim: 'Round robin spreads load evenly.',
        correction:
          'It spreads requests evenly. When request cost or backend speed varies, the work and the queues are uneven.',
      },
      {
        claim: 'Always sending to the least loaded backend is optimal.',
        correction:
          'With many balancers and delayed information every balancer chooses the same backend at once. Randomised choice among a few candidates avoids that herding.',
      },
    ],
    modelAnswer:
      'Variable request cost with occasionally slow backends calls for least outstanding requests, because it routes by in-flight work rather than by turn. The per-user cache needs affinity that survives scaling, so consistent hashing on the user id: only about one Nth of users move when a backend is added. Many balancers with stale load data are the classic herding problem, which power of two random choices solves without coordination. And uniform requests on identical backends are fine with round robin. Hashing the client IP modulo N looks like affinity but remaps most clients on every change and skews badly behind NAT.',
    followUps: [
      {
        prompt:
          'A new instance joins a pool balanced by least outstanding requests and immediately times out. What happened and what do you change?',
        difficulty: 'intermediate',
        keyPoints: [
          'The new instance has zero in-flight requests, so it looks like the best target and receives a burst',
          'It is cold: JIT compilation, empty caches and unfilled connection pools make it slow, so requests pile up',
          'Use slow start (ramp its weight over a period) and readiness that reflects warm-up',
          'Pre-warm with synthetic traffic if the cold period is long',
        ],
      },
      {
        prompt: 'With consistent hashing on user id, one very active user overloads a backend. What are your options?',
        difficulty: 'advanced',
        keyPoints: [
          'Consistent hashing with bounded loads: a backend above a load cap passes the key to the next one on the ring',
          'Detect hot keys and replicate their state to several backends, choosing among them',
          "Split the hot user's work by a secondary key where the cache permits it",
          'Accept that affinity and perfect evenness conflict, and decide which matters for this cache',
        ],
      },
    ],
    prerequisites: ['Load balancers', 'Consistent hashing basics'],
    versions: [],
    references: [
      {
        title: 'Envoy documentation: Supported load balancers',
        url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers',
        kind: 'official',
      },
      {
        title: 'The Power of Two Choices in Randomized Load Balancing (Mitzenmacher)',
        kind: 'paper',
        locator: 'IEEE Transactions on Parallel and Distributed Systems 12(10), 2001',
      },
      {
        title: 'Site Reliability Engineering, chapter 20: Load Balancing in the Datacenter',
        url: 'https://sre.google/sre-book/load-balancing-datacenter/',
        kind: 'book',
      },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-scaling-003',
    tags: ['service-discovery', 'kubernetes', 'grpc', 'http2', 'load-balancing'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'New pricing pods stay idle after a scale-out',
    prompt:
      "An `orders` service runs 6 replicas on Kubernetes. Each replica creates one gRPC channel to `pricing.shop.svc.cluster.local:9090`, a standard ClusterIP Service, using the default client configuration. Under load the `pricing` Deployment is scaled from 3 to 9 pods. The new pods pass their readiness probes and appear in the Service's EndpointSlices, yet they receive almost no traffic, while the 3 original pods stay at 90% CPU.\n\nSelect all statements that are correct.",
    options: [
      {
        id: 'per-connection',
        text: 'kube-proxy chooses a backend pod when a connection is opened to the Service IP, not for each request sent over that connection.',
        rationale:
          'Correct. kube-proxy works at the transport layer: it picks a backend when the connection is set up and every packet of that connection follows the same path. It cannot see individual gRPC calls.',
      },
      {
        id: 'long-lived',
        text: 'gRPC multiplexes all calls over long-lived HTTP/2 connections, so the existing connections, and with them all calls, stay on the original pods.',
        rationale:
          'Correct. Six client replicas hold six connections, all opened before the scale-out, so they land only on the three original pods. Nothing makes them reconnect.',
      },
      {
        id: 'headless',
        text: 'A headless Service combined with a client-side `round_robin` policy lets each client open connections to every pod and spread calls over them.',
        rationale:
          'Correct. A headless Service returns the pod IPs from DNS. A gRPC client with `round_robin` keeps a subchannel per address and rotates calls across them. The client still has to re-resolve to notice new pods.',
      },
      {
        id: 'max-age',
        text: 'Setting a maximum connection age on the `pricing` servers makes clients reconnect periodically, and the new connections are spread across all 9 pods.',
        rationale:
          'Correct. When a connection reaches its maximum age the server sends GOAWAY and the client opens a new connection, which kube-proxy assigns to any ready pod. Load converges over one connection lifetime.',
      },
      {
        id: 'dns-ttl',
        text: "Lowering the DNS TTL of the Service name makes the clients' resolvers return the new pod addresses sooner, so the channels start using them.",
        rationale:
          'The name of a ClusterIP Service resolves to one stable virtual IP that never changes when pods are added. Fresher DNS answers return the same address.',
      },
      {
        id: 'affinity',
        text: 'ClusterIP Services pin each client to one pod through client-IP session affinity by default, so setting `sessionAffinity: None` on the Service fixes the imbalance.',
        rationale: 'The default is already `None`. The imbalance comes from connection reuse, not from affinity.',
      },
      {
        id: 'ipvs',
        text: 'Switching kube-proxy from iptables mode to IPVS mode makes it balance individual gRPC calls, because IPVS supports least-connection scheduling.',
        rationale:
          'IPVS is also a transport-layer balancer. Its scheduling algorithms, least-connection included, choose a backend per connection, and the existing connections would still stay where they are. Balancing per call needs something that understands HTTP/2.',
      },
    ],
    answer: ['per-connection', 'long-lived', 'headless', 'max-age'],
    explanation:
      'Two facts combine.\n\n1. **A ClusterIP Service balances connections.** Its virtual IP is implemented by kube-proxy rules (iptables, IPVS or nftables) that pick a backend when a connection is established. All packets of that connection then go to the same pod.\n2. **gRPC uses few, long-lived connections.** HTTP/2 multiplexes many concurrent calls over one connection, and with the default `pick_first` policy and a single resolved address, each client channel holds one connection. Six clients, six connections, opened when only three pods existed.\n\nSo every call goes to the original three pods until something forces a reconnect. The new pods are healthy and registered; nobody connects to them.\n\nThe remedies move the balancing to a layer that sees calls, or make connections turn over:\n\n- **Client-side balancing**: a headless Service exposes the pod IPs through DNS, and a gRPC client configured with `round_robin` connects to all of them. The client re-resolves DNS when connections fail or the server closes them, so new pods are picked up when the client reconnects or re-resolves, not instantly.\n- **Connection ageing**: a server-side maximum connection age (with a grace period) sends GOAWAY so clients reconnect, and each reconnect is balanced afresh.\n- **A layer-7 proxy**, such as a service-mesh sidecar or an Envoy-based gateway, balances individual HTTP/2 streams across endpoints that it learns from the Kubernetes API.\n\nThe same effect hits any protocol that keeps connections open: database pools, AMQP connections and HTTP/1.1 keep-alive pools also stay on the pods that existed when they connected.',
    productionImplications:
      'Autoscaling that adds pods does not relieve load for clients with persistent connections, so a horizontal autoscaler can scale out repeatedly while latency stays bad, and the metrics look like the new pods are simply not needed. Check per-pod request rates after every scale-out, not only the aggregate. For internal gRPC traffic choose deliberately between client-side balancing (headless Services and `round_robin`, or xDS), a mesh, and connection ageing on servers. Connection ageing also helps after rolling deployments, which otherwise leave the last pods to start with the fewest connections.',
    misconceptions: [
      {
        claim: 'A Kubernetes Service load-balances requests.',
        correction:
          'A ClusterIP Service balances connections. Per-request balancing for multiplexed protocols needs a client-side policy or a layer-7 proxy.',
      },
      {
        claim: 'If new pods are Ready and listed as endpoints, they will receive traffic.',
        correction:
          'Only new connections are spread to them. Clients that reuse existing connections keep sending everything to the pods they first reached.',
      },
    ],
    modelAnswer:
      'The Service balances connections, not calls: kube-proxy picks a pod when a connection is opened. gRPC runs everything over a few long-lived HTTP/2 connections, so the six client connections were made when there were three pods and they never move. DNS TTLs, session affinity or IPVS change nothing, because the Service IP is stable and IPVS is still per connection. To fix it I would either balance on the client, with a headless Service and the round_robin policy so each client connects to every pod, or put a layer-7 proxy in the path, and in any case set a maximum connection age on the servers so connections turn over and rebalance after scale-outs and deployments.',
    followUps: [
      {
        prompt:
          'You switch to a headless Service with `round_robin`. Pods are later scaled from 9 back to 3. What can go wrong during and after the scale-in?',
        difficulty: 'advanced',
        keyPoints: [
          'Clients hold subchannels to terminated pods until connections fail; calls in flight on them fail unless retried',
          'Pods need graceful shutdown: stop being Ready, send GOAWAY, drain in-flight calls before exiting',
          'DNS answers may be cached briefly, so clients can try addresses that no longer exist',
          'Retry policies for idempotent calls cover the gap; non-idempotent calls need idempotency keys',
        ],
      },
      {
        prompt: 'Compare client-side load balancing with a sidecar proxy for this traffic.',
        difficulty: 'advanced',
        keyPoints: [
          'Client-side: no extra hop and no extra component, but every client library and language needs the right configuration',
          'Sidecar: uniform policy, retries, mTLS and telemetry for all languages, at the cost of extra latency, resources and operational complexity',
          'Both need a source of endpoints: DNS for headless Services, or the Kubernetes API through xDS',
          'Policy changes are centralised with a mesh and spread across codebases without one',
        ],
      },
    ],
    prerequisites: ['Kubernetes Services', 'HTTP/2 multiplexing'],
    versions: [
      {
        tech: 'Kubernetes',
        range: 'current releases',
        note: 'All kube-proxy modes (iptables, IPVS, nftables) select a backend per connection.',
      },
    ],
    references: [
      {
        title: 'Kubernetes documentation: Virtual IPs and Service Proxies',
        url: 'https://kubernetes.io/docs/reference/networking/virtual-ips/',
        kind: 'official',
      },
      {
        title: 'Kubernetes documentation: Service (headless Services)',
        url: 'https://kubernetes.io/docs/concepts/services-networking/service/',
        kind: 'official',
      },
      { title: 'gRPC blog: gRPC Load Balancing', url: 'https://grpc.io/blog/grpc-load-balancing/', kind: 'article' },
    ],
    hints: ['At which layer does kube-proxy work, and how many connections does a gRPC channel hold?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'distsys-scaling-004',
    tags: ['consistent-hashing', 'virtual-nodes', 'rebalancing', 'hot-spots'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Where the keys of a removed node go on a hash ring',
    prompt:
      'A cache cluster places keys with consistent hashing. Each of its five nodes has exactly **one** position on the ring and owns the arc of keys that precedes it.\n\nStatement: when one node is removed, its keys are spread roughly evenly over the remaining four nodes.',
    answer: false,
    explanation:
      "On a ring each key belongs to the first node clockwise from the key's position. If a node with a single position disappears, every key on its arc now finds the **next** node clockwise first. That one neighbour takes over the whole arc; the other three nodes are untouched.\n\nWith five nodes of equal share, the neighbour goes from about 20% of the keys to about 40%: its load and memory double at the moment the cluster is already short of capacity. In practice the shares are not even equal to begin with, because five random positions produce arcs of very different lengths.\n\nThe fix is **virtual nodes**: each physical node takes many positions (tens to hundreds) on the ring. Its arcs are then scattered, and when it leaves, each small arc goes to whichever node follows it, so the load spreads across all the survivors. Many positions also even out the initial shares and make weighting easy, since a larger machine can take more positions.\n\nWhat consistent hashing does guarantee, even with one position per node, is that **only** the removed node's keys move. Keys owned by the other nodes keep their owner.",
    productionImplications:
      'A single-position ring turns one node failure into an overload of its neighbour, which can fail next and pass a double share on to its own neighbour: a cascading failure walking round the ring. Check how your client library places nodes (many default to around a hundred or more virtual positions, some to one), and size each node for the share it inherits when a peer fails. Dashboards per node, rather than cluster averages, make the uneven inheritance visible.',
    misconceptions: [
      {
        claim: 'Consistent hashing spreads load evenly whenever membership changes.',
        correction:
          'It limits how many keys move. Where they move depends on the positions; with one position per node they all go to a single neighbour.',
      },
      {
        claim: 'Virtual nodes are only about balancing the initial distribution.',
        correction:
          "They also decide who inherits load on failure: with many positions the departed node's keys spread across all survivors.",
      },
    ],
    modelAnswer:
      "False. With one position per node, a key belongs to the next node clockwise, so when a node goes away its whole arc falls to its single successor. That neighbour roughly doubles its load while the other three see nothing, which is exactly when you can least afford it. Consistent hashing only promises that the removed node's keys are the only ones that move. To spread them I give each node many virtual positions, so its arcs are scattered and the survivors each take a small piece.",
    followUps: [
      {
        prompt: 'Your nodes have different memory sizes. How do you make consistent hashing respect that?',
        difficulty: 'intermediate',
        keyPoints: [
          'Give each node a number of virtual positions proportional to its capacity',
          'Alternatively use weighted rendezvous hashing, which scores each node and scales by weight',
          'Recompute expected shares after changing weights; a weight change moves keys too',
          'Monitor actual memory use per node, since key sizes and access patterns vary',
        ],
      },
      {
        prompt: 'How does rendezvous (highest random weight) hashing compare with a ring with virtual nodes?',
        difficulty: 'advanced',
        keyPoints: [
          'For each key, score every node with hash(key, node) and pick the highest; no ring structure is stored',
          "Removing a node moves only its keys, and they spread evenly because each key's second choice is independent",
          'Lookup costs O(N) hash computations per key, fine for tens of nodes, not for thousands without a hierarchy',
          'Picking the top k scores gives a natural replica set',
        ],
      },
    ],
    prerequisites: ['Hash functions', 'Sharding'],
    versions: [],
    references: [
      {
        title: "Dynamo: Amazon's Highly Available Key-value Store (DeCandia et al.)",
        kind: 'paper',
        locator: 'SOSP 2007, section 4.2 Partitioning',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Partitioning by Hash of Key; Rebalancing Partitions',
      },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-scaling-005',
    tags: ['resharding', 'online-migration', 'change-data-capture', 'routing', 'cutover'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Moving a key range to a new shard without downtime',
    prompt:
      'A sharded database routes each customer-id range to one shard through a routing table that every application instance reads. One range has outgrown its shard and must move to a new shard while the application keeps reading and writing. Losing a write or serving a write from two shards at once is not acceptable; a pause of a second or two for writes to that range is.\n\nPut the migration steps in order.',
    items: [
      {
        id: 'snapshot',
        text: 'Create the target shard and copy a consistent snapshot of the range, recording the change-log position that the snapshot corresponds to.',
      },
      {
        id: 'catch-up',
        text: "Stream the source's changes for the range, starting at the recorded position, into the target until it is only seconds behind.",
      },
      {
        id: 'freeze',
        text: 'Stop accepting writes for the range on the source and wait until the target has applied every remaining change.',
      },
      { id: 'switch', text: 'Point the range at the target in the routing table and let writes resume there.' },
      {
        id: 'retire',
        text: 'Keep the source copy unchanged for a grace period as a rollback option, then delete the range from the source.',
      },
    ],
    order: ['snapshot', 'catch-up', 'freeze', 'switch', 'retire'],
    explanation:
      'The procedure is a copy followed by a short, controlled hand-over of write ownership.\n\n1. **Snapshot with a position.** A bulk copy takes minutes or hours while writes continue. Recording the exact change-log position the snapshot reflects (an LSN, a binlog coordinate, a GTID set) is what makes the next step lossless: every change after the snapshot will be replayed, and nothing before it is replayed twice.\n2. **Catch up.** Change data capture applies the ongoing writes to the target. The lag shrinks to seconds, which bounds the pause in the next step.\n3. **Freeze.** Writes for the range stop on the source, so the stream has a definite end. Waiting until the target has applied it means the target now holds every acknowledged write. This is the only moment writes are paused, and it is short because the catch-up was done beforehand.\n4. **Switch.** The routing table now names the target, and writes resume. Because the source stopped accepting writes before the switch, no write can be accepted by both shards: there is exactly one owner at any instant. Application instances that read a stale routing entry hit a source that refuses writes for the range and must re-read the routing table and retry.\n5. **Retire.** The source copy is the rollback plan. Delete it only after the target has run correctly for a while.\n\nSwitching routing before freezing would let in-flight writes land on the source after the stream was drained, which loses them, or let both shards accept writes for the same range. Freezing before catching up would make the pause as long as the remaining lag.',
    productionImplications:
      'Tools that do this for you (Vitess resharding, Citus shard moves, the rebalancers of distributed SQL databases) follow the same structure, and their failure modes are the ones above: replication slots or binlogs that must be retained for the whole copy, catch-up that never converges because the write rate exceeds apply throughput, and clients that cache routing and keep writing to the old owner. Throttle the copy so it does not hurt production latency, verify with checksums before the switch, and if rollback must not lose writes made after the switch, run reverse replication from target to source until the grace period ends.',
    misconceptions: [
      {
        claim: 'Copying the data and then switching the routing table is enough.',
        correction:
          'Writes made during the copy are missed unless a change stream from a known position is replayed, and writes in flight at the switch are lost unless the source stops accepting them first.',
      },
      {
        claim: 'An online migration means writes are never paused.',
        correction:
          'A brief freeze is what guarantees a single owner. Systems that avoid it need another way to fence the old owner, such as epoch numbers checked on every write.',
      },
    ],
    modelAnswer:
      'First I create the target and copy a consistent snapshot of the range, noting the change-log position it corresponds to. Then I stream changes from that position until the target is seconds behind. Then I freeze writes for the range on the source and wait for the target to apply the tail, so it has every acknowledged write. Only then do I flip the routing entry and resume writes on the target. The freeze before the flip is what guarantees there is never more than one shard accepting writes for the range, and stale clients get refused by the source and re-read the routing. Finally I keep the source copy for a while as a rollback option before deleting it.',
    followUps: [
      {
        prompt: 'The catch-up lag stays at several minutes and never shrinks. Why might that be, and what do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'The target applies changes more slowly than the source produces them: single-threaded apply, missing indexes, or the target shard is undersized',
          'Long-running transactions on the source can hold back the stream',
          'Parallelise apply by key where order per key is preserved, or move the range at a quieter time',
          'Splitting the range into smaller pieces reduces the write rate each migration must keep up with',
        ],
      },
      {
        prompt:
          'How do you make rollback possible after the switch without losing writes that the target has accepted?',
        difficulty: 'expert',
        keyPoints: [
          'Start reverse replication from target to source at the switch, so the source stays current',
          'Rollback is then the same freeze-and-switch procedure in the other direction',
          'Without reverse replication, rolling back discards every write made on the target since the switch',
          'Keep the reverse stream until the grace period ends, then stop it and delete the source range',
        ],
      },
    ],
    prerequisites: ['Sharding', 'Change data capture', 'Replication logs'],
    versions: [],
    references: [
      {
        title: 'Vitess documentation: Resharding',
        url: 'https://vitess.io/docs/user-guides/configuration-advanced/resharding/',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Rebalancing Partitions; Chapter 11, Change Data Capture',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-scaling-006',
    tags: ['sharding', 'shard-key', 'multi-tenancy', 'hot-partitions', 'rebalancing'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Choosing a shard key for a multi-tenant invoicing database',
    prompt:
      'A B2B invoicing product stores all data in one PostgreSQL primary with read replicas. Write load and table sizes will exceed what one primary can handle within a year. There are about 40,000 tenants. Almost every request is scoped to one tenant; a few internal reports aggregate across tenants. The largest tenant holds 8% of all invoices and is growing fastest, and the 20 largest tenants hold 45%.\n\nPropose how to shard the data: the shard key, how keys map to shards, what happens to the largest tenants, how cross-tenant reports and schema changes work, and how you will add capacity later.',
    rubric: [
      {
        id: 'key-choice',
        text: 'Chooses tenant id as the primary shard key and justifies it by the access pattern: most queries and transactions stay on one shard, and tenant-scoped joins and constraints keep working',
        weight: 3,
        level: 'must',
      },
      {
        id: 'indirection',
        text: 'Maps tenants to shards through a directory or a fixed set of logical partitions, not hash modulo the shard count, so that capacity can be added by moving tenants or partitions',
        weight: 3,
        level: 'must',
      },
      {
        id: 'big-tenants',
        text: 'Addresses the large tenants explicitly: dedicated shards, or a secondary key within the tenant, with the cost that tenant-wide queries then fan out',
        weight: 3,
        level: 'must',
      },
      {
        id: 'cross-shard',
        text: 'Moves cross-tenant reporting off the shards: change data capture or a pipeline into a warehouse, or scatter-gather with accepted latency',
        weight: 2,
        level: 'must',
      },
      {
        id: 'routing',
        text: 'Explains how requests find their shard (a routing layer or library with a cached directory) and what happens when the directory changes',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'global-data',
        text: 'Handles shared data and identifiers: reference tables replicated to every shard, globally unique ids that do not depend on one sequence',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'operations',
        text: 'Covers operating many shards: schema migrations rolled out per shard with backward-compatible changes, backups, monitoring per shard',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'moves',
        text: 'Describes moving a tenant between shards online (copy, catch up, brief freeze, switch) and uses it for rebalancing',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'alternatives',
        text: 'Weighs alternatives and timing: vertical scaling, splitting by function, an off-the-shelf distributed PostgreSQL or SQL database, and when sharding is worth its permanent cost',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Shards by invoice id, so every tenant-scoped query becomes a scatter-gather',
      'Uses hash modulo the number of shards with no plan for adding shards',
      'Ignores the largest tenants or assumes load will be even',
      'Runs cross-tenant reports as live joins across all shards on the request path',
      'Treats sharding as reversible or cheap',
    ],
    explanation:
      "**Shard key.** The key should follow the unit that queries and transactions stay within. Here that is the tenant: nearly every request is tenant-scoped, so with `tenant_id` as the key, a request touches one shard, local transactions and foreign keys keep working, and tenant isolation becomes physical. Sharding by invoice id would spread every tenant over every shard and turn each tenant query into a scatter-gather.\n\n**Mapping.** Do not use `hash(tenant_id) % shards`, because adding a shard would remap most tenants. Use indirection:\n- a **directory** (tenant to shard) that a routing layer caches, which allows placing any tenant anywhere, or\n- a fixed, large number of **logical partitions** (say 4,096), with tenants hashed to partitions and partitions assigned to shards by a table. Adding capacity moves partitions.\nThe directory is more flexible for an uneven population like this one.\n\n**Large tenants.** At 8% and growing, the largest tenant will outgrow a shard of its own. Options: give the top tenants dedicated shards first; when one tenant is too big for any shard, add a second level for that tenant (for example by customer id within the tenant), accepting that tenant-wide queries for it fan out. Plan this before it is urgent, because the second-level key must exist in the schema.\n\n**Cross-tenant work.** Reports that aggregate over all tenants should read from a warehouse fed by change data capture from every shard, not run live across shards. Shared reference data (currencies, tax tables) is replicated to every shard. Identifiers must be globally unique without a central sequence: UUIDs (ideally time-ordered) or ids that embed the shard.\n\n**Operating it.** Every schema change now runs N times and must be backward compatible during the rollout. Backups, monitoring and capacity planning become per shard. Moving a tenant uses the online procedure: copy, catch up from a change stream, freeze the tenant's writes briefly, switch the directory entry.\n\n**Timing.** Sharding is a permanent cost. Before committing, exhaust cheaper steps (a larger primary, archiving old invoices, moving heavy reporting off the primary) and evaluate a distributed PostgreSQL extension or a distributed SQL database that does the routing and rebalancing for you.",
    productionImplications:
      'The decisions that hurt later are the ones that cannot be changed cheaply: the shard key, the id scheme and whether a directory exists. Get those right first. Expect the tenant size distribution to stay skewed, and plan placement by measured load per tenant, not by tenant count. Build tooling for per-shard migrations and for tenant moves early, because without it rebalancing never happens and the largest shard becomes the bottleneck the project was meant to remove.',
    misconceptions: [
      {
        claim: 'A hash of the shard key spreads load evenly, so hot spots cannot occur.',
        correction:
          'Hashing spreads keys, not load. One tenant with 8% of the data is one key and lands on one shard regardless of the hash.',
      },
      {
        claim: 'Cross-shard queries are just slower queries.',
        correction:
          'They lose transactional consistency across shards, their latency is set by the slowest shard, and their cost grows with the shard count. Most designs move them to a separate analytical store.',
      },
    ],
    modelAnswer:
      'I would shard by tenant id, because almost every request and transaction is scoped to a tenant, so each request stays on one shard and I keep local transactions and constraints. Tenants map to shards through a directory that the routing layer caches, not a hash modulo the shard count, so I can add a shard and move specific tenants onto it.\n\nThe distribution is very skewed, so I place by load. The biggest tenants get their own shards from the start, and for the largest one I plan a second-level key, such as customer id within the tenant, for when it outgrows a single shard; queries across that whole tenant then fan out, which I accept for one tenant.\n\nCross-tenant reports move to a warehouse fed by change data capture from every shard. Reference data is replicated to all shards, and ids become globally unique, time-ordered UUIDs rather than a sequence.\n\nOperationally, schema changes roll out per shard and must be backward compatible, and I need a tenant-move tool: copy, catch up from the change log, freeze the tenant briefly, flip the directory entry. Before all this I would check whether a bigger primary, archiving and moving reports off the primary buy another year, or whether a distributed PostgreSQL option does the routing for us, because sharding is a cost we pay forever.',
    followUps: [
      {
        prompt:
          'The directory service that maps tenants to shards becomes unavailable. What happens to requests, and how do you design for it?',
        difficulty: 'advanced',
        keyPoints: [
          'Routers cache the directory, so existing mappings keep working; the directory is off the request path',
          'Only changes (new tenants, moves) depend on the directory being up',
          'The directory is small and can be replicated widely, or stored in a consensus-backed store',
          'Moves must fence the old shard so that a router with a stale cache cannot write to it',
        ],
        modelAnswer:
          'The directory must not be on the hot path. Every router keeps the full mapping in memory, since forty thousand entries is tiny, and refreshes it by watching for changes. If the directory is down, routing continues from the cache, and only new tenant creation and tenant moves wait. I would store it in a small consensus-backed store or a replicated table. The risk with caching is a stale entry after a move, so the old shard must refuse writes for a tenant it no longer owns; the router then refreshes and retries. That makes staleness a retry rather than a correctness problem.',
      },
      {
        prompt:
          'Two years later the largest tenant alone needs more write capacity than your biggest shard. Walk through splitting it.',
        difficulty: 'expert',
        keyPoints: [
          'Introduce a second-level key inside the tenant (customer or account id) that most of its queries filter on',
          'The schema and every query path for that tenant must carry the second-level key; tenant-wide uniqueness constraints need a new home',
          'Migrate sub-ranges of the tenant online with the same copy, catch-up, freeze and switch procedure',
          'Tenant-wide reports for it fan out or move to the warehouse; tenant-wide transactions must be redesigned or avoided',
          'Consider whether this tenant warrants a dedicated deployment with its own capacity planning and contract',
        ],
        modelAnswer:
          'I need a second partitioning dimension inside that tenant, ideally something most of its queries already filter on, like the customer account. First I make sure every table and query for the tenant carries that key, and I find the constraints that span the whole tenant, such as invoice-number uniqueness, and give them a home, for example a number allocator per sub-shard prefix. Then the directory learns a second level for this tenant only: tenant plus account range maps to a shard. I move account ranges one at a time with the usual copy, catch-up, freeze and switch. What the tenant loses is cheap tenant-wide queries and transactions; reports go to the warehouse, and any workflow that touched many accounts in one transaction gets redesigned. At that size I would also discuss a dedicated deployment for them, with capacity tied to the contract.',
      },
    ],
    prerequisites: ['Sharding', 'Multi-tenant data models', 'Change data capture'],
    versions: [],
    references: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Partitioning; Skewed Workloads and Relieving Hot Spots; Request Routing',
      },
      {
        title: 'Citus documentation: Choosing Distribution Column',
        url: 'https://docs.citusdata.com/en/stable/sharding/data_modeling.html',
        kind: 'official',
        locator: 'Multi-Tenant Apps, Best Practices; Table Co-Location',
      },
      {
        title: 'Citus documentation: Cluster Management',
        url: 'https://docs.citusdata.com/en/stable/admin_guide/cluster_management.html',
        kind: 'official',
        locator: 'Tenant Isolation; Shard Rebalancing',
      },
      {
        title: 'Vitess documentation: Resharding',
        url: 'https://vitess.io/docs/user-guides/configuration-advanced/resharding/',
        kind: 'official',
        locator: 'Start the Reshard; Validate Correctness (VDiff); Switch Traffic',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      checks: ['explanation', 'rubric', 'references', 'claims'],
      by: 'second-model',
      limitations:
        'Tenant key, co-location, unique constraints, tenant isolation and online shard moves were checked against Citus and Vitess docs. The directory design, id scheme and timing advice are judgement, read for balance.',
      fingerprint: 'c026f3f4855345ec',
    },
  },
  {
    id: 'distsys-scaling-007',
    tags: ['latency', 'throughput', 'horizontal-scaling', 'queueing', 'capacity'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Adding workers to a service whose requests take 800 ms',
    prompt:
      "A report endpoint is served by one worker that handles one request at a time. Each request needs **800 ms** of work, and at today's load requests rarely wait for the worker. The team adds four identical workers behind a load balancer, five in total, with negligible balancing overhead.\n\nWhat changes?",
    options: [
      {
        id: 'throughput-not-latency',
        text: 'Maximum throughput rises about five times, to 6.25 requests per second; one request still takes about 800 ms.',
        rationale:
          'Correct. Throughput is the number of requests completed per unit of time, and it grows with the number of workers. Latency is the time one request takes, and extra workers do not make one request faster. Latency improves only when requests were waiting in a queue.',
      },
      {
        id: 'latency-divided',
        text: 'The latency of each request drops to about 160 ms, because five workers now share the work of every request.',
        rationale:
          'One request is still handled by one worker and still needs 800 ms. Parallel workers shorten the waiting time, not the service time of a single request.',
      },
      {
        id: 'both-same',
        text: 'Neither changes, because the work per request is the same.',
        rationale:
          'The capacity changes: five workers complete five requests at the same time, so the throughput limit is five times higher, and requests that would have queued now wait less.',
      },
      {
        id: 'throughput-same-latency-lower',
        text: 'Throughput stays at 1.25 requests per second, but latency improves because the requests are spread over five workers.',
        rationale:
          'The reverse is true. One worker at 800 ms per request completes at most 1.25 requests per second, five workers up to 6.25, while the time one request takes is unchanged.',
      },
    ],
    answer: 'throughput-not-latency',
    explanation:
      '**Latency** is how long one request takes from sending to response. **Throughput** is how many requests the system completes per unit of time. They are related but not the same: a worker that takes 800 ms per request can complete 1 / 0.8 = 1.25 requests per second at most, so five workers can complete up to 6.25.\n\nThe two measures are linked through queueing. While the load is below capacity, a request starts almost at once and its latency is its service time, here 800 ms. When the load approaches or exceeds capacity, requests wait in a queue, and latency grows with the waiting time even though throughput is at its limit. More workers move that limit up, so waiting time shrinks, but the 800 ms of a request that does not wait stays. To lower that floor you need a faster implementation, caching, or splitting the work of one request across workers.\n\nBecause latency varies from request to request, it is reported as percentiles such as p50 and p99, not only as a mean.',
    productionImplications:
      'Scaling out is the right answer to a throughput or queueing problem and the wrong answer to a slow request. Before adding instances, check whether latency is high at low load, which means the work itself is slow, or only at high load, which means queueing. Look at percentiles per endpoint: a healthy mean can hide a slow tail that users feel.',
    misconceptions: [
      {
        claim: 'Throughput and latency are two names for performance, so improving one improves the other.',
        correction:
          'They can move independently. Batching raises throughput and often raises latency, and caching lowers latency without adding capacity.',
      },
      {
        claim: 'The average latency describes what users experience.',
        correction: 'Users feel the slow requests. Percentiles, for example p99, show the tail that an average hides.',
      },
    ],
    modelAnswer:
      'Throughput goes up about five times, from 1.25 to 6.25 requests per second, because five workers run in parallel. Latency for a request that does not have to wait stays around 800 ms, since one worker still does one request. It improves only if requests were queueing before. If the goal is a faster response, I would make the work cheaper or cache it, not add workers.',
    followUps: [
      {
        prompt:
          'The p99 latency was 6 seconds before the change and is 900 ms after. Is that consistent with your answer?',
        difficulty: 'intermediate',
        keyPoints: [
          'Yes: the slow tail was queueing time, which extra capacity removes',
          'The 800 ms service time remains as the floor',
          'Check the median at low load to confirm that the floor did not move',
        ],
      },
    ],
    prerequisites: ['Processes and threads', 'Requests and responses'],
    versions: [],
    references: [
      {
        title: 'Google SRE Book: Monitoring Distributed Systems (latency, traffic, percentiles)',
        url: 'https://sre.google/sre-book/monitoring-distributed-systems/',
        kind: 'book',
      },
      {
        title: 'Apache Kafka documentation: Design, Efficiency (batching trades latency for throughput)',
        url: 'https://kafka.apache.org/42/design/design/',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 1, Describing Performance',
      },
    ],
    hints: ['How many requests per second can one worker finish if each takes 0.8 s?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'SRE monitoring chapter fetched: latency is the time to service a request, percentiles and histograms over means. Throughput and the 1.25 and 6.25 requests per second arithmetic are by definition. Kafka batching and the Kleppmann chapter not checked.',
      fingerprint: '4ef8ab4fdb0faa74',
    },
  },
  {
    id: 'distsys-scaling-008',
    tags: ['multi-region', 'active-active', 'replication', 'conflicts', 'rpo'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'What two writable regions with last-writer-wins actually guarantee',
    prompt:
      'Larchmere Clinics books patient appointments. To survive a regional outage it runs the booking service in two regions. Each region accepts bookings for any clinic and writes to its own database; the databases replicate to each other asynchronously, usually within a second, and a conflict on the same slot is resolved by keeping the write with the later timestamp.\n\nThe architect says: "Every booking is now stored in two regions, so a regional outage loses nothing and double bookings are impossible." Which statement is accurate?',
    options: [
      {
        id: 'loss-and-conflict',
        text: 'A failed region loses its unreplicated bookings, and both regions can accept one slot; last-writer-wins then drops one booking.',
        rationale:
          'Correct. Asynchronous replication means the most recent writes exist in one region only until copied, so RPO is not zero. Two regions writing the same slot within the replication delay both succeed locally, and last-writer-wins discards one of them without telling anyone.',
      },
      {
        id: 'rpo-zero',
        text: 'The recovery point is zero, because each booking is written to both regions before the patient sees any confirmation of it.',
        rationale:
          'The setup confirms after the local write. The copy to the other region happens later, so writes still in flight are lost with the region.',
      },
      {
        id: 'ntp-fixes',
        text: 'Last-writer-wins is safe once both regions synchronise their clocks with NTP, since the earlier booking is then always kept.',
        rationale:
          'It keeps the later write, not the earlier one, and synchronised clocks only make "later" more accurate. Either way one of two patients loses a confirmed slot.',
      },
      {
        id: 'partition-only',
        text: 'Double bookings can only happen during a network partition between the two regions; in normal operation replication prevents them.',
        rationale:
          'Any two bookings for the same slot within the replication delay conflict, partition or not. A partition only widens the window.',
      },
      {
        id: 'sync-free',
        text: 'Switching to synchronous replication keeps both regions writable and removes the conflict at no cost in latency.',
        rationale:
          'Synchronous replication adds at least one round trip between regions to every write, and it does not by itself order two concurrent writers; a lock or a single owner per slot does.',
      },
    ],
    answer: 'loss-and-conflict',
    explanation:
      "Two independent writers with asynchronous replication give neither zero data loss nor uniqueness. **Loss:** a booking confirmed in region A exists only there until it is replicated, so if A fails during that window it is gone or, at best, stranded until A returns. **Conflict:** if region A books slot 10:30 for one patient and region B books it for another before either has seen the other's write, both succeed; last-writer-wins later overwrites one of them, so a patient holding a confirmation no longer has a booking. The usual fix is **one writer per slot**: give each clinic a home region that owns its bookings, route writes there, and fail ownership over deliberately when a region is lost.",
    productionImplications:
      'Before accepting active-active for data with an invariant, ask which region owns each record. If the answer is "either", the design needs conflict resolution that the business accepts, and for bookings, stock or balances it usually does not. Measure replication lag in time and treat it as the window in which a regional failure loses data.',
    misconceptions: [
      {
        claim: 'Two regions with replication means no data loss.',
        correction:
          'Only synchronous replication gives a zero recovery point, at the cost of cross-region latency on every write. Asynchronous replication loses what had not yet been copied.',
      },
      {
        claim: 'Last-writer-wins resolves conflicts.',
        correction:
          'It chooses which write to discard, silently. That is acceptable for some data (a profile picture) and not for data with invariants.',
      },
    ],
    modelAnswer:
      'The claim is wrong on both counts. With asynchronous replication a regional outage loses the bookings confirmed there but not yet copied, so the recovery point is the replication lag at the moment of failure, not zero. And because both regions accept writes for the same slots, two patients can be confirmed for one slot within the replication delay; last-writer-wins later discards one of them without telling anyone. I would give each clinic a home region that owns its bookings, route its writes there, keep the other region as a replica for reads and failover, and move ownership deliberately during a regional outage.',
    followUps: [
      {
        prompt: 'With a home region per clinic, what happens to bookings when the home region fails?',
        difficulty: 'advanced',
        keyPoints: [
          'Writes for those clinics stop until ownership moves',
          'Ownership moves to the other region after the old one is fenced, so it cannot keep accepting writes',
          'Bookings not yet replicated are missing until the old region returns and they are reconciled',
          'The clinic may run read-only or on a fallback process during the switch',
        ],
      },
    ],
    prerequisites: ['Leader-based replication', 'Replication lag'],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications',
        kind: 'book',
        locator: 'Chapter 5, Replication: multi-leader replication, handling write conflicts',
      },
      {
        title: 'AWS whitepaper: Disaster recovery options in the cloud',
        url: 'https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'ede70ce79cbc7695',
      limitations:
        'Part 7A. An independent model checked the key and distractors against the AWS disaster recovery whitepaper (fetched) and DDIA ch. 5 (knowledge), including option lengths for answer cues. No human review.',
    },
  },
  {
    id: 'distsys-scaling-009',
    tags: ['multi-region', 'failover', 'failback', 'rpo', 'rto', 'ownership'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Failing over and back for an e-lending platform with licence limits',
    prompt:
      'Folio Commons runs e-book lending for public libraries in two countries. Each library has a number of licences per title; a loan is allowed only while loans in progress for that title are fewer than the library\'s licences, and publishers audit this. Libraries in country A are served from region A and libraries in country B from region B. Each region\'s database replicates asynchronously to the other, with a lag that is usually under two seconds and reaches 20 seconds during the evening peak of about 60 loans a second per region.\n\nRegion A becomes unreachable on a Sunday evening. The business wants lending in country A back within an hour, and says losing "a few loans" is acceptable but lending beyond the licences is not.\n\nDesign the failover and the failback. Cover who decides and when, how region A is kept from accepting loans once region B takes over, what is lost and how you find it, the licence limit during and after the switch, and how you know the plan works before you need it.',
    rubric: [
      {
        id: 'targets',
        text: 'Restates the targets as an RTO of about an hour and an RPO bounded by the replication lag, and computes the worst case (20 seconds at 60 loans a second is about 1,200 loans)',
        weight: 2,
        level: 'must',
      },
      {
        id: 'decision',
        text: 'Puts the failover decision with a person or a well-guarded automation that waits long enough to rule out a brief blip, with a runbook',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'fencing',
        text: "Fences region A before region B accepts its libraries' writes (revoked credentials, routing removed, its primary stopped or demoted), so there are never two writers",
        weight: 3,
        level: 'must',
      },
      {
        id: 'licence-limit',
        text: 'Explains that loans lost in replication make region B undercount loans in progress, so it may lend beyond licences, and chooses a guard such as a temporary safety margin or holding the affected titles until reconciliation',
        weight: 3,
        level: 'senior',
      },
      {
        id: 'failback',
        text: 'Fails back by rebuilding region A as a replica of B, extracting the loans that never replicated, reconciling them and returning ownership in a planned window, never by simply restarting A as a primary',
        weight: 3,
        level: 'must',
      },
      {
        id: 'drills',
        text: 'Proves the plan with regular drills that measure the recovery time and check dependencies such as identity, DNS and configuration in the surviving region',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'cost-simple',
        text: 'Weighs the cost of standby capacity and says when a simpler restore-from-backup plan would meet the targets',
        weight: 1,
        level: 'staff',
      },
    ],
    redFlags: [
      'Lets both regions accept loans for country A after the failover',
      'Promotes region B automatically on the first failed health check',
      'Restarts region A as a primary when it returns and replicates "both ways"',
    ],
    explanation:
      "This is a home-region design: each library has exactly one writing region, which keeps the licence limit a local check. A regional failure forces that ownership to move. The two dangers are a second writer, if region A is not fenced, and a stale count, because region B's copy lacks the last seconds of loans. The second is easy to miss: region B believes fewer copies are on loan than really are, and a busy title can be lent beyond its licences. Failback is the riskier half of the plan and is usually skipped in drills.",
    productionImplications:
      'Regional failover is rare, so it fails on what nobody exercised: credentials only valid in region A, DNS records with long lifetimes, configuration that drifted. A drill twice a year that moves real libraries and back, with the recovery time measured, is what turns a diagram into a capability.',
    misconceptions: [
      {
        claim: 'When the failed region comes back, replication catches up and both copies agree again.',
        correction:
          'The loans written in region A after its last replicated position exist only there. If region B has since accepted writes, the two histories diverge and must be reconciled, not merged automatically.',
      },
    ],
    modelAnswer:
      "The targets are an RTO of about an hour and an RPO of up to the replication lag: in the evening that is up to 20 seconds, so about 1,200 loans could be missing from region B. The on-call engineer decides, after alerts have confirmed region A unreachable for several minutes, following a runbook. Before region B takes over country A's libraries, region A is fenced: its database credentials for the application are revoked, routing to it is removed and, if reachable, its primary is stopped. Then region B's replica of A's data is promoted for those libraries. Because region B may be missing recent loans, it would undercount loans in progress, so until reconciliation each title in country A lends with a safety margin of one or two licences, or titles near their limit are held. When region A returns it is rebuilt as a replica of region B. The loans it wrote after its last replicated position are extracted and compared with what region B did; borrowers keep their loans, and any title lent beyond its licences is reported to the publisher or recalled. Ownership moves back in a planned window with the same fencing steps. The plan is proved by a drill twice a year that moves a group of libraries and back, measures the time and finds missing dependencies. If an hour is acceptable and data loss is tolerated, restoring from backups in another region might be enough, at much lower cost.",
    followUps: [
      {
        prompt: 'The business now asks for an RPO of zero for loans. What does that cost?',
        difficulty: 'expert',
        keyPoints: [
          'Synchronous replication to the other region before each loan is confirmed',
          'At least one cross-region round trip added to every loan',
          'If the other region is unreachable, either loans stop or the system falls back to asynchronous replication and the RPO is no longer zero',
          'Often cheaper: accept a small RPO and reconcile with publishers',
        ],
        modelAnswer:
          'An RPO of zero means a loan is confirmed only after the other region has it, so every loan waits for at least one cross-region round trip. It also means deciding what happens when the other region is unreachable: either loans stop, which trades data loss for downtime, or replication falls back to asynchronous and the RPO is no longer zero during that time. For e-lending, a small RPO with reconciliation is usually the better trade.',
      },
    ],
    prerequisites: ['Replication lag', 'Failover and fencing', 'RPO and RTO'],
    versions: [],
    references: [
      {
        title: 'AWS whitepaper: Disaster recovery options in the cloud',
        url: 'https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html',
        kind: 'official',
      },
      {
        title: 'Google SRE Book, Chapter 26: Data Integrity',
        url: 'https://sre.google/sre-book/data-integrity/',
        kind: 'book',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '9813d3b06eeeffc5',
      limitations:
        'Part 7A. An independent model recomputed the figures (20 s at 60/s is about 1,200 loans), checked the rubric against the model answer and the claims against the AWS DR whitepaper (fetched) and the SRE book (knowledge). No human review.',
    },
  },
])
