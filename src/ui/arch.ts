import type { ArchGraph, EdgeKind, NodeKind } from '@/domain/content/schema'

export const NODE_KIND_LABEL: Record<NodeKind, string> = {
  client: 'Client',
  'api-gateway': 'API gateway',
  'load-balancer': 'Load balancer',
  service: 'Service',
  'sql-db': 'SQL database',
  'nosql-db': 'NoSQL database',
  redis: 'Redis',
  kafka: 'Kafka',
  rabbitmq: 'RabbitMQ',
  worker: 'Worker',
  'object-storage': 'Object storage',
  cdn: 'CDN',
  monitoring: 'Monitoring',
  replica: 'Replica',
  shard: 'Shard',
  external: 'External system',
}

/** Two-letter tag drawn on each node, so that kind never depends on colour alone. */
export const NODE_KIND_TAG: Record<NodeKind, string> = {
  client: 'CL',
  'api-gateway': 'GW',
  'load-balancer': 'LB',
  service: 'SV',
  'sql-db': 'SQL',
  'nosql-db': 'NoSQL',
  redis: 'RD',
  kafka: 'KF',
  rabbitmq: 'MQ',
  worker: 'WK',
  'object-storage': 'OBJ',
  cdn: 'CDN',
  monitoring: 'MON',
  replica: 'REP',
  shard: 'SH',
  external: 'EXT',
}

export type NodeFamily = 'edge' | 'compute' | 'data' | 'messaging' | 'support'

export const NODE_FAMILY: Record<NodeKind, NodeFamily> = {
  client: 'edge',
  'api-gateway': 'edge',
  'load-balancer': 'edge',
  cdn: 'edge',
  external: 'edge',
  service: 'compute',
  worker: 'compute',
  'sql-db': 'data',
  'nosql-db': 'data',
  redis: 'data',
  'object-storage': 'data',
  replica: 'data',
  shard: 'data',
  kafka: 'messaging',
  rabbitmq: 'messaging',
  monitoring: 'support',
}

/** Border colour per family. The tag and label carry the meaning; colour only groups. */
export const FAMILY_COLOR: Record<NodeFamily, string> = {
  edge: 'var(--muted)',
  compute: 'var(--series-1)',
  data: 'var(--series-3)',
  messaging: 'var(--series-2)',
  support: 'var(--line-strong)',
}

export const EDGE_KIND_LABEL: Record<EdgeKind, string> = {
  sync: 'Synchronous call',
  'async-publish': 'Publishes to',
  consume: 'Consumes from',
  replication: 'Replicates to',
  cache: 'Caches in',
  cdc: 'Change data capture',
  'shard-of': 'Shard of',
  observes: 'Observes',
}

/** Stroke dash pattern per connection kind, so kinds are distinguishable without colour. */
export const EDGE_DASH: Record<EdgeKind, string | undefined> = {
  sync: undefined,
  'async-publish': '7 4',
  consume: '7 4',
  replication: '2 4',
  cache: '8 3 2 3',
  cdc: '12 4',
  'shard-of': '2 3',
  observes: '1 5',
}

export const NODE_WIDTH = 168
export const NODE_HEIGHT = 56

export function describeGraph(graph: ArchGraph): { nodes: string[]; edges: string[] } {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  return {
    nodes: graph.nodes.map((n) => `${n.label} (${NODE_KIND_LABEL[n.kind]}${n.instances && n.instances > 1 ? `, ${n.instances} instances` : ''})`),
    edges: graph.edges.map((e) => {
      const from = byId.get(e.from)?.label ?? e.from
      const to = byId.get(e.to)?.label ?? e.to
      return `${from} → ${to}: ${EDGE_KIND_LABEL[e.kind].toLowerCase()}${e.label ? ` (${e.label})` : ''}`
    }),
  }
}

export function emptyGraph(): ArchGraph {
  return { nodes: [], edges: [] }
}
