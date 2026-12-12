import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'consistent-hashing',
  title: 'Consistent hashing: key movement and load skew',
  area: 'backend',
  summary:
    'Place 1000 seeded keys on nodes three ways: hash mod N, a hash ring with one position per node, and a ring with V virtual nodes per node. Add or remove a node, or change V, and count how many keys move, where they go, and how even the load is.',
  objectives: [
    { concept: 'hash-partitioning', objective: 'hp-ring' },
    { concept: 'hash-partitioning', objective: 'hp-remap' },
  ],
  level: 3,
  minutes: 10,
  prerequisites: ['hash-function'],
  learn: [
    'Why hash mod N moves most keys when N changes: going from N to N + 1 nodes moves about N/(N + 1) of them.',
    'Why a ring moves only the keys that the new node takes over, or that the removed node held.',
    'Why one position per node gives uneven arcs, so the moved share and the per-node load vary widely.',
    'How virtual nodes even out the load and spread a removed node’s keys over all the survivors.',
    'How to read max/mean as a measure of load skew.',
  ],
  assumptions: [
    'The hash is FNV-1a 32-bit followed by the MurmurHash3 fmix32 finalizer, applied to key strings and to "<node>#<i>" for ring positions.',
    'A key belongs to the first node position at or after its hash, clockwise, wrapping past 2^32 − 1.',
    'Under mod N the nodes are numbered in the order they were added, and a removed node’s number is taken by the nodes after it.',
    'The 1000 keys are generated from seed 1 and are all equally heavy.',
  ],
  simplifications: [
    'Every key counts once: there are no hot keys, no key sizes and no request rates.',
    'Each key has one owner: replication to the next nodes on the ring is not modelled.',
    'No data is transferred and membership changes are instant; real systems stream data and must agree on membership.',
    'Load figures come from a sample of 1000 keys, so each node’s count has sampling noise of about ±14 keys; even perfectly equal arcs would show max/mean of about 1.05 to 1.1.',
    'Real systems use other hashes and token layouts (fixed hash slots, chosen tokens), so their figures differ from these.',
  ],
  scenarios: ['add-node', 'add-node-ring', 'remove-node', 'virtual-nodes'],
  predictions: [
    {
      id: 'mod-n-add',
      scenario: 'add-node',
      beforeStep: 0,
      prompt:
        'Four nodes hold 1000 keys. The next action adds a fifth node. Under hash mod N, roughly what fraction of the keys changes owner?',
      options: [
        { id: 'about-20', text: 'About 1/5: only the keys the new node needs.' },
        { id: 'about-50', text: 'About half.' },
        { id: 'about-80', text: 'About 4/5.' },
        { id: 'all', text: 'Every key.' },
      ],
      answer: 'about-80',
      explanation:
        'A key stays put only if h mod 4 equals h mod 5, which holds for about one hash in five (h mod 20 in 0 to 3). So about 4/5 move; here 819 of 1000. Only about 1/5 needed to move to fill the new node; the rest move between old nodes for no benefit. Not every key moves, because some residues agree.',
    },
    {
      id: 'ring-add-destination',
      scenario: 'add-node-ring',
      beforeStep: 0,
      prompt:
        'Four nodes on a ring with 64 virtual nodes per node. The next action adds node-5. Afterwards, where do the keys that move go?',
      options: [
        { id: 'new-node', text: 'All of them go to node-5.' },
        { id: 'mostly-new', text: 'Mostly to node-5, a few between old nodes.' },
        { id: 'everywhere', text: 'They are reshuffled among all five nodes.' },
      ],
      answer: 'new-node',
      explanation:
        'Adding node-5 inserts its positions on the ring. A key changes owner only if one of those positions is now the first at or after its hash, so every moved key goes to node-5. No key moves between old nodes, not even a few, because their positions did not change. Here 207 keys (20.7%) moved, close to the 1/5 node-5 should hold. The ring with one position per node also sends every moved key to node-5, but 488 of them (48.8%), because its single arc happens to be long.',
    },
    {
      id: 'ring-remove-spread',
      scenario: 'remove-node',
      beforeStep: 0,
      prompt:
        'Five nodes, ring with 64 virtual nodes per node. The next action removes node-3. What happens to the keys?',
      options: [
        { id: 'spread', text: 'Only node-3’s keys move, spread over all four survivors.' },
        { id: 'neighbour', text: 'Only node-3’s keys move, all to one neighbour.' },
        { id: 'some-survivors', text: 'Only node-3’s keys move, to some but not all of the survivors.' },
        { id: 'reshuffle', text: 'Keys move between all nodes.' },
      ],
      answer: 'spread',
      explanation:
        'Each of node-3’s 64 arcs passes to whichever node holds the next position clockwise, and those differ from arc to arc, so its keys spread over all survivors. On the ring with one position per node, all of node-3’s keys go to its single clockwise neighbour, which may then carry twice the load. Keys of other nodes do not move on either ring.',
    },
    {
      id: 'vnodes-skew',
      scenario: 'virtual-nodes',
      beforeStep: 0,
      prompt:
        'Four nodes with V = 1: one ring position each. The next action sets V to 16. What happens to max/mean, the busiest node’s load divided by the mean?',
      options: [
        { id: 'lower', text: 'It falls: the load becomes more even.' },
        { id: 'higher', text: 'It rises.' },
        { id: 'same', text: 'It stays the same: the keys did not change.' },
      ],
      answer: 'lower',
      explanation:
        'With one position per node, each node’s share is one random arc, and arcs vary a lot (max/mean 1.97 here). With 16 positions a node’s share is the sum of 16 arcs, which varies less, so max/mean falls (to 1.35 here). The trend holds on average; between nearby values of V it can wobble, because the positions are fixed by the hash.',
    },
  ],
  checks: ['distsys-scaling-004', 'distsys-scaling-001', 'sysdesign-scaling-005'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-kafka-hot-partition',
      why: 'Kafka’s default partitioner is the hash mod N case: adding partitions moves many keys, but each key still maps to one partition. Keys here are equally heavy, so the hot tenant’s skew is not shown; the incident supplies it.',
    },
  ],
  references: [
    {
      title: 'Consistent Hashing and Random Trees (Karger et al.)',
      url: 'https://dl.acm.org/doi/10.1145/258533.258660',
      kind: 'paper',
      locator: 'STOC 1997',
    },
    {
      title: "Dynamo: Amazon's Highly Available Key-value Store (DeCandia et al.)",
      url: 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf',
      kind: 'paper',
      locator: 'SOSP 2007, section 4.2 Partitioning Algorithm (ring, virtual nodes)',
    },
    {
      title: 'FNV hash: IETF draft "The FNV Non-Cryptographic Hash Algorithm"',
      url: 'https://datatracker.ietf.org/doc/draft-eastlake-fnv/',
      kind: 'spec',
    },
    {
      title: 'Designing Data-Intensive Applications (Kleppmann)',
      kind: 'book',
      locator: 'Chapter 6, Partitioning by Hash of Key; Rebalancing Partitions',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: '98688a770ad4c79b',
    limitations:
      "Reviewed earlier (2026-12-12); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
  },
})
