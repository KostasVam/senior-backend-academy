/**
 * Foundations checklist: networking.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('networking', [
  {
    id: 'network-layers',
    title: 'Network layers',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-002' },
        { kind: 'question', id: 'distsys-scaling-003' },
        { kind: 'question', id: 'networking-transport-009' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-networking-l4-vs-l7-balancing' },
      ],
      note: 'The path DNS -> TCP/QUIC -> TLS -> HTTP and L4 versus L7 are covered; no item on the layer model (link, IP, transport, application) itself.',
    },
    concepts: ['network-layers-and-ethernet'],
  },
  {
    id: 'ethernet-fundamentals',
    title: 'Ethernet fundamentals',
    audit: { coverage: 'none', found: [], note: 'No content on frames, MAC addresses, switches or ARP.' },
    concepts: ['network-layers-and-ethernet'],
  },
  {
    id: 'ip-addresses',
    title: 'IP addresses',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'infra-delivery-006' },
        { kind: 'question', id: 'infra-containers-005' },
        { kind: 'primer', id: 'infrastructure/delivery-cloud' },
      ],
      note: 'Address ranges appear only in cloud VPC planning and container networking; IPv4/IPv6, private ranges and loopback are not assessed.',
    },
    concepts: ['ip-addressing-and-routing'],
  },
  {
    id: 'subnets',
    title: 'Subnets',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'infra-delivery-006' },
        { kind: 'primer', id: 'infrastructure/delivery-cloud' },
      ],
      note: 'One intermediate item computes CIDR subnets for a VPC; subnet masks, broadcast domains and gateways are not covered.',
    },
    concepts: ['ip-addressing-and-routing'],
  },
  {
    id: 'routing',
    title: 'Routing',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item on routing tables, default gateways or next hops; only container bridge networks are touched.',
    },
    deferred:
      'The lesson network-addressing-and-transport teaches routing tables and longest-prefix matching, but no question or exercise assesses them yet; the host-side gateway decision is assessed under ip-addressing-and-routing only.',
  },
  {
    id: 'ports',
    title: 'Ports',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-004' },
        { kind: 'question', id: 'infra-containers-005' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
      ],
      note: 'Ephemeral port exhaustion and container port publishing are assessed; well-known ports and port-to-process binding are not.',
    },
    concepts: ['tcp-connection'],
  },
  {
    id: 'sockets',
    title: 'Sockets',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-006' },
        { kind: 'question', id: 'networking-transport-004' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
      ],
      note: 'The TCP byte-stream behaviour of a socket and its local port cost are assessed; socket API (listen, accept, backlog) and file descriptors are not.',
    },
    concepts: ['tcp-connection'],
  },
  {
    id: 'tcp-and-udp',
    title: 'TCP and UDP',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-transport-006' },
        { kind: 'question', id: 'networking-transport-002' },
        { kind: 'question', id: 'networking-transport-004' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-networking-tcp-vs-udp' },
      ],
      note: 'TCP guarantees, cost and head-of-line blocking are covered; UDP is only in a flashcard and the primer.',
    },
    concepts: ['tcp-connection'],
  },
  {
    id: 'tcp-connection-establishment',
    title: 'TCP connection establishment',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-004' },
        { kind: 'question', id: 'networking-transport-008' },
        { kind: 'question', id: 'networking-transport-001' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
      ],
      note: 'Connection lifecycle, TIME_WAIT and handshake cost per call are assessed; no item asks about SYN, SYN-ACK, ACK itself.',
    },
    concepts: ['tcp-connection'],
  },
  {
    id: 'reliability-and-retransmission',
    title: 'Reliability and retransmission',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-002' },
        { kind: 'question', id: 'networking-transport-007' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-networking-tcp-vs-udp' },
      ],
      note: 'Head-of-line blocking caused by retransmission and SYN retransmission limits appear; sequence numbers, ACKs and RTO are not assessed.',
    },
    concepts: ['tcp-connection'],
  },
  {
    id: 'flow-control',
    title: 'Flow control',
    audit: {
      coverage: 'none',
      found: [
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-networking-tcp-vs-udp' },
      ],
      note: 'Only named in one primer sentence and a flashcard; no item or explanation of the receive window.',
    },
    concepts: ['tcp-flow-congestion'],
  },
  {
    id: 'congestion-control',
    title: 'Congestion control',
    audit: {
      coverage: 'none',
      found: [
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-networking-tcp-vs-udp' },
      ],
      note: 'Only named in one primer sentence and a flashcard; no item or explanation of slow start or congestion windows.',
    },
    concepts: ['tcp-flow-congestion'],
  },
  {
    id: 'dns',
    title: 'DNS',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-transport-005' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-networking-dns-ttl-failover' },
      ],
      note: 'TTL, caching and failover through DNS are assessed; record types and resolution hierarchy are missing.',
    },
    concepts: ['dns-resolution'],
  },
  {
    id: 'http',
    title: 'HTTP',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-http-002' },
        { kind: 'question', id: 'networking-http-001' },
        { kind: 'question', id: 'networking-http-004' },
        { kind: 'question', id: 'networking-http-005' },
        { kind: 'question', id: 'networking-http-006' },
        { kind: 'question', id: 'networking-http-007' },
        { kind: 'question', id: 'networking-transport-002' },
        { kind: 'primer', id: 'networking-api/http-semantics' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-networking-etag-conditional' },
        { kind: 'flashcard', id: 'concept-networking-put-vs-patch' },
      ],
      note: 'Methods, status codes, caching, conditional requests, CORS and HTTP/2 are well covered; HTTP/1.1 message format and headers are only implicit.',
    },
    concepts: ['http-semantics'],
  },
  {
    id: 'tls',
    title: 'TLS',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-001' },
        { kind: 'question', id: 'security-crypto-002' },
        { kind: 'question', id: 'security-identity-007' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
      ],
      note: 'Handshake order and TLS goals are assessed but only at advanced level or inside a matching item; no basic item on what TLS guarantees or certificate validation errors.',
    },
    concepts: ['tls-handshake'],
  },
  {
    id: 'proxies',
    title: 'Proxies',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-003' },
        { kind: 'question', id: 'networking-transport-007' },
        { kind: 'question', id: 'distsys-scaling-002' },
        { kind: 'question', id: 'networking-http-007' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-networking-l4-vs-l7-balancing' },
      ],
      note: 'Reverse proxies and load balancers (timeouts, L4/L7) are covered; forward proxies and TLS termination are barely addressed.',
    },
    concepts: ['reverse-proxy'],
  },
  {
    id: 'nat',
    title: 'NAT',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No content on NAT, source address translation or its effect on connection tracking.',
    },
    concepts: ['nat'],
  },
  {
    id: 'connection-pooling',
    title: 'Connection pooling',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-transport-008' },
        { kind: 'question', id: 'spring-web-004' },
        { kind: 'question', id: 'networking-transport-004' },
        { kind: 'question', id: 'networking-transport-007' },
        { kind: 'question', id: 'networking-transport-003' },
        { kind: 'question', id: 'databases-ops-005' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'incident', id: 'incident-hikari-pool-exhaustion' },
      ],
      note: 'HTTP and database connection pooling, keep-alive and exhaustion are well covered.',
    },
    concepts: ['db-connection-pool'],
  },
  {
    id: 'timeouts-and-latency',
    title: 'Timeouts and latency',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-transport-007' },
        { kind: 'question', id: 'networking-transport-008' },
        { kind: 'question', id: 'distsys-resilience-001' },
        { kind: 'question', id: 'sysdesign-estimation-006' },
        { kind: 'question', id: 'sysdesign-estimation-007' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'primer', id: 'distributed-systems/resilience' },
        { kind: 'flashcard', id: 'concept-distsys-deadline-propagation' },
        { kind: 'incident', id: 'incident-retry-storm-cascade' },
      ],
      note: 'Connect, read and total timeouts, deadlines and tail latency are covered; round-trip time and propagation delay basics are not.',
    },
    concepts: ['timeouts'],
  },
])
