/** Concept registry: networking. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'dns-resolution',
    title: 'DNS resolution and caching',
    aliases: ['DNS', 'name resolution', 'DNS TTL', 'domain name lookup'],
    domain: 'networking',
    summary:
      'DNS maps a hostname to records (for example A, AAAA, CNAME) by querying a recursive resolver, which asks authoritative servers. Answers are cached at several layers for the record TTL, so a change is not seen everywhere at once.',
    modules: [
      {
        module: 'networking-api',
        subtopic: 'transport-protocols',
      },
    ],
    objectives: [
      {
        id: 'dns-resolve-and-cache',
        level: 1,
        text: 'Describe how a hostname is resolved through a recursive resolver and authoritative servers, and how record TTLs govern caching at each layer.',
        relevance: 'essential',
      },
      {
        id: 'dns-stale-address',
        level: 2,
        text: 'Explain why clients, JVMs and pooled connections keep using an old address after a DNS change, and choose TTL and client cache settings accordingly.',
        relevance: 'expected',
      },
      {
        id: 'dns-failover-judgement',
        level: 3,
        text: 'Evaluate DNS-based failover and load distribution given TTLs, resolver and client caching, and long-lived connections.',
        relevance: 'advanced',
      },
    ],
    related: ['request-lifecycle', 'tcp-connection'],
    resources: [
      {
        kind: 'primer',
        id: 'networking-api/transport-protocols',
      },
      {
        kind: 'flashcard',
        id: 'concept-networking-dns-ttl-failover',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'networking-transport-012',
        objective: 'dns-failover-judgement',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'networking-transport-011',
        objective: 'dns-resolve-and-cache',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-005',
        objective: 'dns-stale-address',
        dimensions: ['recognition', 'mechanism', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'RFC 1035: Domain Names, Implementation and Specification',
        url: 'https://www.rfc-editor.org/rfc/rfc1035',
        kind: 'spec',
        locator: 'Section 3.2.1, Format (TTL field)',
      },
      {
        title: 'Java SE 21 API: java.net.InetAddress (InetAddress Caching)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/net/InetAddress.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '17+',
        note: 'Without a security manager, successful lookups are cached for an implementation-specific period unless networkaddress.cache.ttl is set.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the recursive-to-authoritative resolution model (RFC 1034 not fetched).',
      fingerprint: '852125657d2ac1ec',
    },
  },
  {
    id: 'tcp-connection',
    title: 'TCP connections',
    aliases: ['TCP', 'sockets', 'three-way handshake', 'TIME_WAIT', 'ephemeral ports'],
    domain: 'networking',
    summary:
      'TCP provides a reliable, ordered byte stream between two endpoints identified by address and port pairs. A connection is opened with a three-way handshake; loss is repaired by acknowledgement and retransmission. It preserves no message boundaries.',
    modules: [
      {
        module: 'networking-api',
        subtopic: 'transport-protocols',
      },
    ],
    objectives: [
      {
        id: 'tcp-byte-stream',
        level: 1,
        text: 'Describe TCP as a reliable, ordered byte stream without message boundaries, and what sequence numbers, acknowledgements and retransmission provide.',
        relevance: 'essential',
      },
      {
        id: 'tcp-socket-lifecycle',
        level: 2,
        text: 'Explain the three-way handshake, connection identity by address and port, and TIME-WAIT, and estimate when ephemeral ports run out under connection churn.',
        relevance: 'expected',
      },
      {
        id: 'tcp-head-of-line',
        level: 3,
        text: 'Evaluate how one ordered byte stream affects multiplexed protocols such as HTTP/2 under packet loss, and where UDP-based transports such as QUIC differ.',
        relevance: 'advanced',
      },
    ],
    related: ['timeouts', 'request-lifecycle'],
    resources: [
      {
        kind: 'primer',
        id: 'networking-api/transport-protocols',
      },
      {
        kind: 'flashcard',
        id: 'concept-networking-tcp-vs-udp',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'networking-transport-006',
        objective: 'tcp-byte-stream',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-004',
        objective: 'tcp-socket-lifecycle',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-002',
        objective: 'tcp-head-of-line',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'RFC 9293: Transmission Control Protocol (TCP)',
        url: 'https://www.rfc-editor.org/rfc/rfc9293',
        kind: 'spec',
        locator: 'Section 2.2, Key TCP Concepts',
      },
      {
        title: 'Linux kernel documentation: IP Sysctl (ip_local_port_range, tcp_tw_reuse)',
        url: 'https://docs.kernel.org/networking/ip-sysctl.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Linux',
        range: 'current kernels',
        note: 'Default ip_local_port_range is 32768 to 60999; tcp_tw_reuse defaults to 2 (loopback only); TIME-WAIT lasts 60 seconds.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: HTTP/2 head-of-line blocking and QUIC (RFC 9113 and 9000 not fetched). The 60 s TIME-WAIT was read from the kernel source.',
      fingerprint: '367b68ad7e206d66',
    },
  },
  {
    id: 'tls-handshake',
    title: 'TLS handshake, certificates and termination',
    aliases: ['TLS', 'SSL', 'HTTPS', 'TLS 1.3', 'TLS termination', 'X.509 certificates'],
    domain: 'networking',
    summary:
      'TLS authenticates a server (and optionally a client) with certificates and establishes keys for an encrypted, integrity-protected channel over TCP. A full TLS 1.3 handshake normally takes one round trip before the client can send application data. A proxy may terminate TLS and forward plain or re-encrypted traffic.',
    modules: [
      {
        module: 'networking-api',
        subtopic: 'transport-protocols',
      },
    ],
    objectives: [
      {
        id: 'tls-purpose',
        level: 1,
        text: 'Recognise what TLS provides (confidentiality, integrity, server authentication) and the role of certificates, chains of trust and the requested server name.',
        relevance: 'essential',
      },
      {
        id: 'tls-handshake-flow',
        level: 2,
        text: 'Explain the TLS 1.3 handshake in order, including the key exchange, certificate verification and the point from which traffic is encrypted.',
        relevance: 'expected',
      },
      {
        id: 'tls-termination-failures',
        level: 3,
        text: 'Diagnose handshake failures (trust, name, expiry, protocol versions) and evaluate where in the path to terminate TLS.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['tcp-connection'],
    related: ['reverse-proxy', 'request-lifecycle'],
    resources: [
      {
        kind: 'primer',
        id: 'networking-api/transport-protocols',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'networking-transport-014',
        objective: 'tls-termination-failures',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'networking-transport-013',
        objective: 'tls-purpose',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'networking-transport-001',
        objective: 'tls-handshake-flow',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'RFC 9846: The Transport Layer Security (TLS) Protocol Version 1.3',
        url: 'https://www.rfc-editor.org/rfc/rfc9846',
        kind: 'spec',
        locator: 'Section 2, Protocol Overview',
      },
    ],
    versions: [
      {
        tech: 'TLS',
        range: '1.3',
        note: 'RFC 9846, which obsoletes RFC 8446. TLS 1.2 needs two round trips and allows non-ephemeral key exchange.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: that a TLS 1.2 full handshake needs two round trips (RFC 5246 not fetched).',
      fingerprint: '227284e44506829c',
    },
  },
  {
    id: 'reverse-proxy',
    title: 'Reverse proxies and load balancers',
    aliases: ['load balancer', 'API gateway', 'layer 4 versus layer 7', 'ingress', 'L7 proxy'],
    domain: 'networking',
    summary:
      'A reverse proxy accepts client connections and forwards requests to backends; it may terminate TLS, route, and balance load. Layer 4 balancers distribute connections, layer 7 balancers distribute individual requests. Policies include round robin, least requests and consistent hashing.',
    modules: [
      {
        module: 'networking-api',
        subtopic: 'transport-protocols',
      },
      {
        module: 'distributed-systems',
        subtopic: 'scaling-topology',
      },
    ],
    objectives: [
      {
        id: 'proxy-roles',
        level: 1,
        text: 'Define reverse proxy, API gateway and load balancer, and the difference between layer 4 and layer 7 balancing.',
        relevance: 'essential',
      },
      {
        id: 'lb-policy-choice',
        level: 2,
        text: 'Choose a load-balancing policy (round robin, least outstanding requests, power of two choices, consistent hashing) for a given traffic pattern.',
        relevance: 'expected',
      },
      {
        id: 'proxy-failure-modes',
        level: 3,
        text: 'Diagnose imbalance and resets behind proxies: per-connection balancing of HTTP/2 and gRPC, idle-timeout mismatches and health-check behaviour.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['http-semantics', 'tls-handshake'],
    related: ['request-lifecycle', 'timeouts'],
    resources: [
      {
        kind: 'primer',
        id: 'networking-api/transport-protocols',
      },
      {
        kind: 'primer',
        id: 'distributed-systems/scaling-topology',
      },
      {
        kind: 'flashcard',
        id: 'concept-networking-l4-vs-l7-balancing',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'networking-transport-015',
        objective: 'proxy-roles',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'distsys-scaling-002',
        objective: 'lb-policy-choice',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'distsys-scaling-003',
        objective: 'proxy-failure-modes',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-009',
        objective: 'proxy-failure-modes',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-003',
        objective: 'proxy-failure-modes',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Envoy documentation: Supported load balancers',
        url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers',
        kind: 'official',
      },
      {
        title: 'gRPC blog: gRPC Load Balancing',
        url: 'https://grpc.io/blog/grpc-load-balancing/',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Kubernetes',
        range: 'current releases',
        note: 'ClusterIP Services are balanced per connection by kube-proxy.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: idle-timeout mismatches and health-check failure modes.',
      fingerprint: '269b638ecd5c45c4',
    },
  },
  {
    id: 'tcp-flow-congestion',
    title: 'TCP flow control and congestion control',
    aliases: ['receive window', 'congestion window', 'cwnd', 'slow start', 'rwnd', 'TCP throughput'],
    domain: 'networking',
    summary:
      'TCP limits what a sender may have in flight with two separate values: the window the receiver advertises protects a slow receiver, and the congestion window kept by the sender protects the network. A new connection starts with a small congestion window and grows it, and loss shrinks it.',
    modules: [{ module: 'networking-api', subtopic: 'transport-protocols' }],
    objectives: [
      {
        id: 'flowcc-distinguish',
        level: 1,
        text: "Distinguish flow control, where the receiver's advertised window protects a slow receiver, from congestion control, where the sender's congestion window protects the network.",
        relevance: 'expected',
      },
      {
        id: 'flowcc-slow-start',
        level: 3,
        text: 'Explain why a new connection starts slowly and why packet loss reduces throughput, and relate this to the value of reusing warm connections.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['tcp-connection'],
    related: ['tcp-connection', 'db-connection-pool', 'timeouts'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-transport-017',
        objective: 'flowcc-distinguish',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-018',
        objective: 'flowcc-slow-start',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'RFC 5681: TCP Congestion Control',
        url: 'https://www.rfc-editor.org/rfc/rfc5681',
        kind: 'spec',
        locator: 'Section 3.1, Slow Start and Congestion Avoidance; Section 4.1, Restarting Idle Connections',
      },
      {
        title: 'RFC 9293: Transmission Control Protocol (TCP)',
        url: 'https://www.rfc-editor.org/rfc/rfc9293',
        kind: 'spec',
        locator: 'Section 3.1 (Window field) and Section 3.8.6 (Managing the Window)',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: nothing material; cwnd, rwnd, slow start and idle restart were checked in RFC 5681 and 9293.',
      fingerprint: '3c81f895a2e5a227',
    },
  },
  {
    id: 'nat',
    title: 'Network address translation',
    aliases: ['NAT', 'NAPT', 'NAT gateway', 'port forwarding', 'conntrack', 'SNAT', 'connection tracking'],
    domain: 'networking',
    summary:
      'A NAT device rewrites the addresses and ports of packets that cross it and keeps a translation table so replies find their way back. Hosts behind it can open outbound connections, but cannot receive new inbound ones without a forwarding rule, and idle entries are forgotten after a timeout.',
    modules: [
      { module: 'networking-api', subtopic: 'transport-protocols' },
      { module: 'infrastructure', subtopic: 'containers' },
    ],
    objectives: [
      {
        id: 'nat-define',
        level: 1,
        text: 'Explain how NAT rewrites addresses and ports and keeps a translation table, and why a host behind NAT cannot receive new inbound connections without port forwarding.',
        relevance: 'expected',
      },
      {
        id: 'nat-idle-timeout',
        level: 3,
        text: 'Diagnose long-lived idle connections silently dropped by a NAT or firewall idle timeout, and choose between keepalives and a shorter pool idle or lifetime limit.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['tcp-connection'],
    related: ['tcp-connection', 'db-connection-pool', 'timeouts', 'reverse-proxy'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-transport-019',
        objective: 'nat-define',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-020',
        objective: 'nat-idle-timeout',
        dimensions: ['recognition', 'troubleshooting', 'application'],
      },
    ],
    readings: [
      {
        title: 'RFC 3022: Traditional IP Network Address Translator (Traditional NAT)',
        url: 'https://www.rfc-editor.org/rfc/rfc3022',
        kind: 'spec',
        locator: 'Section 2 (Overview), Section 2.2 (NAPT) and Section 3.1 (Address binding)',
      },
      {
        title: 'RFC 5382: NAT Behavioral Requirements for TCP',
        url: 'https://www.rfc-editor.org/rfc/rfc5382',
        kind: 'spec',
        locator: 'Section 5, REQ-5',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: NAT idle timeouts of minutes in practice; RFC 5382 sets only a lower bound.',
      fingerprint: 'bbaf7355dede480c',
    },
  },
  {
    id: 'network-layers-and-ethernet',
    title: 'Network layers, Ethernet and ARP',
    aliases: [
      'OSI model',
      'TCP/IP model',
      'Internet model',
      'encapsulation',
      'MAC address',
      'ARP',
      'switch',
      'Ethernet frame',
    ],
    domain: 'networking',
    summary:
      'Network software is organised in layers: link, internet (IP), transport (TCP, UDP) and application, each adding its own header and using its own kind of address. On one local network, Ethernet frames reach a neighbour by MAC address, which ARP resolves from an IP address; routers rebuild the frame at every hop.',
    modules: [{ module: 'networking-api', subtopic: 'transport-protocols' }],
    objectives: [
      {
        id: 'nl-layers',
        level: 1,
        text: 'Name the layers of the Internet model (link, internet, transport, application) and match each one with the identifier it uses (MAC address, IP address, port, HTTP Host header).',
        relevance: 'expected',
      },
      {
        id: 'nl-local-delivery',
        level: 2,
        text: 'Explain how a host reaches a neighbour on its own network (the MAC address is resolved from the IP address with ARP) and why the MAC addresses of a frame change at every router while the IP addresses do not.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['ip-addressing-and-routing', 'tcp-connection', 'reverse-proxy'],
    assessments: [
      { kind: 'question', id: 'networking-transport-021', objective: 'nl-layers', dimensions: ['recognition'] },
      {
        kind: 'question',
        id: 'networking-transport-022',
        objective: 'nl-local-delivery',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'RFC 1122: Requirements for Internet Hosts - Communication Layers',
        url: 'https://www.rfc-editor.org/rfc/rfc1122',
        kind: 'spec',
        locator: 'Section 1.1.3, Internet Protocol Suite',
      },
      {
        title: 'RFC 826: An Ethernet Address Resolution Protocol',
        url: 'https://www.rfc-editor.org/rfc/rfc826',
        kind: 'spec',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against RFC 1122 1.1.3 and RFC 826. Not verified: switch MAC learning is taught in the lesson but not assessed, and no objective claims it; OSI layer names.',
      fingerprint: '5ae87b231d622fcb',
    },
  },
  {
    id: 'ip-addressing-and-routing',
    title: 'IP addresses, subnets and routing',
    aliases: [
      'IPv4',
      'IPv6',
      'CIDR',
      'subnet mask',
      'private addresses',
      'RFC 1918',
      'default gateway',
      'routing table',
      'longest prefix match',
      'loopback',
    ],
    domain: 'networking',
    summary:
      'An IP address names an interface on a network, and a prefix length (CIDR) splits it into a network part and a host part. Hosts send traffic to on-link destinations directly and to the default gateway otherwise, and routers forward each packet using their routing table, building a new Ethernet header for every link.',
    modules: [
      { module: 'networking-api', subtopic: 'transport-protocols' },
      { module: 'infrastructure', subtopic: 'delivery-cloud' },
    ],
    objectives: [
      {
        id: 'ip-special',
        level: 1,
        text: 'Recognise the private (RFC 1918), loopback and link-local IPv4 ranges, including their exact bounds (for example 172.16.0.0/12 ends at 172.31.255.255), and what each means in practice.',
        relevance: 'expected',
      },
      {
        id: 'ip-subnet',
        level: 2,
        text: 'Read CIDR notation: derive the size, the network address and the address range of a subnet from an address and a prefix length, and split a block into equal subnets.',
        relevance: 'expected',
      },
      {
        id: 'ip-routing',
        level: 2,
        text: 'Describe how a host chooses between direct delivery and its default gateway by comparing the destination with its own prefix, and what a router changes (the Ethernet header, not the destination IP address) when it forwards a packet.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['network-layers-and-ethernet'],
    related: ['nat', 'tcp-connection', 'reverse-proxy'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-transport-023',
        objective: 'ip-special',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'infra-delivery-006',
        objective: 'ip-subnet',
        dimensions: ['recognition', 'mechanism', 'application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'networking-transport-022',
        objective: 'ip-routing',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'RFC 1918: Address Allocation for Private Internets',
        url: 'https://www.rfc-editor.org/rfc/rfc1918',
        kind: 'spec',
        locator: 'Section 3, Private Address Space',
      },
      {
        title: 'RFC 4632: Classless Inter-domain Routing (CIDR)',
        url: 'https://www.rfc-editor.org/rfc/rfc4632',
        kind: 'spec',
        locator: 'Section 3.1 (prefix notation) and Section 5.1 (longest-match forwarding)',
      },
      {
        title: 'RFC 1122: Requirements for Internet Hosts - Communication Layers',
        url: 'https://www.rfc-editor.org/rfc/rfc1122',
        kind: 'spec',
        locator: 'Section 3.2.1.3 (loopback) and Section 3.3.1 (Routing Outbound Datagrams)',
      },
      {
        title: 'RFC 3927: Dynamic Configuration of IPv4 Link-Local Addresses',
        url: 'https://www.rfc-editor.org/rfc/rfc3927',
        kind: 'spec',
        locator: 'Section 1 (Introduction)',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against RFC 1122, 1918 (not re-fetched), 3927, 4632 and checked with Python ipaddress. Not verified: IPv6 ranges; longest-prefix routing is taught in the lesson but not assessed, so the routing topic stays deferred.',
      fingerprint: '949b791743481fc1',
    },
  },
  {
    id: 'network-failure-diagnosis',
    title: 'Diagnosing network failures from evidence',
    aliases: ['connection refused', 'connection timed out', 'NXDOMAIN', 'SERVFAIL', 'SYN-SENT', '502 Bad Gateway', '504 Gateway Timeout', 'layer by layer'],
    domain: 'networking',
    summary:
      'A failed call fails at one layer first: name resolution, the TCP connection, the TLS handshake, the HTTP exchange, or inside the client while it waits for a pooled connection or a response. Each layer leaves a different signature in dig, ss, curl -v, tcpdump and logs, so the layer can be named from evidence before anything is changed.',
    modules: [
      { module: 'networking-api', subtopic: 'transport-protocols' },
      { module: 'sre', subtopic: 'incident-recovery' },
    ],
    objectives: [
      {
        id: 'nfd-layer-evidence',
        level: 3,
        text: 'Name the failing layer from tool output: NXDOMAIN, SERVFAIL or no answer from dig; RST versus unanswered SYNs in tcpdump and SYN-SENT in ss; a certificate error; an HTTP status produced by a proxy.',
        relevance: 'expected',
      },
      {
        id: 'nfd-client-side',
        level: 3,
        text: 'Tell failures inside the client (waiting for a pooled connection, a read timeout on an established connection) from network failures, using connection states and timings.',
        relevance: 'expected',
      },
      {
        id: 'nfd-triage',
        level: 4,
        text: 'Plan an investigation that narrows a vague symptom ("the call fails") to one layer with the fewest, cheapest observations, and say what evidence would change the conclusion.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['dns-resolution', 'tcp-connection', 'tls-handshake'],
    related: ['network-diagnostic-tools', 'reverse-proxy', 'db-connection-pool', 'timeouts'],
    resources: [],
    assessments: [
      { kind: 'question', id: 'networking-transport-024', objective: 'nfd-layer-evidence', dimensions: ['recognition', 'troubleshooting'] },
      { kind: 'question', id: 'networking-transport-025', objective: 'nfd-layer-evidence', dimensions: ['recognition', 'troubleshooting', 'mechanism'] },
      { kind: 'question', id: 'networking-transport-026', objective: 'nfd-client-side', dimensions: ['recognition', 'troubleshooting'] },
      { kind: 'question', id: 'networking-transport-027', objective: 'nfd-triage', dimensions: ['troubleshooting', 'application', 'communication'] },
      { kind: 'question', id: 'networking-transport-028', objective: 'nfd-layer-evidence', dimensions: ['recognition', 'troubleshooting'] },
    ],
    readings: [
      { title: 'BIND 9 documentation: dig manual page', url: 'https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility', kind: 'official' },
      { title: 'curl manual page (--verbose, --connect-timeout, --max-time, exit codes)', url: 'https://curl.se/docs/manpage.html', kind: 'official' },
      { title: 'tcpdump manual page', url: 'https://www.tcpdump.org/manpages/tcpdump.1.html', kind: 'official' },
      { title: 'ss(8) manual page', url: 'https://man7.org/linux/man-pages/man8/ss.8.html', kind: 'official' },
      { title: 'RFC 9293: Transmission Control Protocol (TCP)', url: 'https://www.rfc-editor.org/rfc/rfc9293', kind: 'spec', locator: 'Section 3.5.2, Reset Generation' },
    ],
    versions: [
      { tech: 'Tools', range: 'DiG 9.18, curl 8.14, iproute2 6.9, tcpdump 4.99', note: 'Versions used for the observed outputs in docs/verification/part7b/network-diagnosis.md.' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'f168493021efe899',
    },
  },
])
