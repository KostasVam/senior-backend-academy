import { defineLessons } from '../define'

/**
 * Lesson: layers, addressing, routing, NAT and TCP windows (Part 4.1, batch 8a).
 * Teaches the new concepts network-layers-and-ethernet and ip-addressing-and-routing, and gives
 * instruction to the existing concepts nat and tcp-flow-congestion, which had none.
 * Every practice step reuses a mapped item.
 */
export default defineLessons([
  {
    id: 'network-addressing-and-transport',
    title: 'Layers, addresses, routes, NAT and TCP windows',
    objectives: [
      { concept: 'network-layers-and-ethernet', objective: 'nl-layers' },
      { concept: 'network-layers-and-ethernet', objective: 'nl-local-delivery' },
      { concept: 'ip-addressing-and-routing', objective: 'ip-special' },
      { concept: 'ip-addressing-and-routing', objective: 'ip-subnet' },
      { concept: 'ip-addressing-and-routing', objective: 'ip-routing' },
      { concept: 'nat', objective: 'nat-define' },
      { concept: 'nat', objective: 'nat-idle-timeout' },
      { concept: 'tcp-flow-congestion', objective: 'flowcc-distinguish' },
      { concept: 'tcp-flow-congestion', objective: 'flowcc-slow-start' },
    ],
    level: 2,
    prerequisites: ['tcp-connection'],
    minutes: 55,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['tcp-connection'],
      },
      {
        id: 'layers-and-local-delivery',
        type: 'explanation',
        title: 'Layers, frames and how a neighbour is found',
        depths: {
          refresher: [
            '- The Internet model has four layers: **link** (Ethernet, Wi-Fi), **internet** (IP), **transport** (TCP, UDP) and **application** (HTTP, DNS, TLS-wrapped HTTP).',
            '- Each layer wraps what it gets from above in its own header (**encapsulation**) and has its own address: **MAC address** (link, one local network), **IP address** (internet, between networks), **port** (transport, a socket on a host), and application names such as the HTTP **Host** header.',
            '- On one local network a frame is delivered by MAC address. A host that knows only the IP address of a neighbour asks with **ARP** (a broadcast "who has this IP?") and caches the answer.',
            '- A router discards the incoming frame and builds a new one for the next link: **MAC addresses change at every hop, IP addresses do not** (unless NAT rewrites them).',
          ].join('\n'),
          foundational: [
            'A browser that fetches `https://shop.example/cart` does not talk to the network in one piece. It hands an HTTP message to TCP, TCP hands a segment to IP, and IP hands a packet to the network card, which puts it on a wire or on the air. Every layer adds a **header** in front of the data it receives and the receiving host removes the headers in reverse order. This is **encapsulation**.',
            '',
            'Each layer needs to say *who* the data is for, and each uses a different kind of address:',
            '',
            '| Layer | Unit | Address | Valid |',
            '|---|---|---|---|',
            '| Application (HTTP) | message | host name, `Host` header, URL | between applications |',
            '| Transport (TCP, UDP) | segment, datagram | **port** (16 bits) | one socket on a host |',
            '| Internet (IP) | packet | **IP address** | across networks |',
            '| Link (Ethernet) | frame | **MAC address** (48 bits) | one local network only |',
            '',
            'The Internet model has four layers (RFC 1122 describes link, IP and transport layers with applications above). You will also hear the seven-layer OSI model, where "layer 4" means transport and "layer 7" the application. Load balancers are named this way: a layer 4 balancer looks at addresses and ports, a layer 7 balancer reads HTTP.',
            '',
            '**Delivery on one network.** Hosts on the same switch or Wi-Fi network exchange Ethernet frames. A **switch** learns which MAC address is reachable on which of its ports by watching the source addresses of the frames it sees, and then forwards each frame only out of the right port. A host usually knows a neighbour only by IP address, so it asks with **ARP** (RFC 826): a broadcast frame "who has 10.0.1.31?" to which the owner replies directly. The answer is cached for a while.',
            '',
            '**Leaving the network.** A host cannot ARP for a machine in another network, because broadcasts do not cross routers. It sends the frame to its **default gateway**, a router on the local network, with the gateway’s MAC address as the frame destination and the real destination’s IP address in the packet. The router strips the Ethernet header, picks the next hop and builds a new frame for the next link.',
            '',
            '**Common misconceptions.** (1) A MAC address does not identify a machine across the internet; it matters only on one link and is replaced at every router. (2) The port belongs to the transport layer, not to IP. (3) ARP works only on the local network, so for a remote server the host resolves the gateway.',
          ].join('\n'),
          mechanism: [
            'A frame has a destination MAC, a source MAC and a type field that says which protocol the payload holds (IPv4, ARP, IPv6), followed by the payload and a checksum. The maximum payload on Ethernet is usually 1,500 bytes (the **MTU**); an IP packet larger than the MTU of a link is fragmented or, more commonly today, the sender is told to use smaller packets. A switch keeps a table from MAC address to port; a frame for an unknown destination is flooded to all ports, and a broadcast frame (all ones) always is. An ARP request is such a broadcast, and its reply is a unicast to the asker. Hosts cache the result for seconds to minutes. Cloud virtual networks emulate this behaviour, but you rarely see ARP in them; the model of "same subnet: direct, otherwise: gateway" still holds.',
          ].join('\n'),
        },
        simplifications: [
          'The OSI model has seven layers and splits the application layer into session, presentation and application; the four-layer model is what real protocol stacks follow.',
          'Fragmentation, VLAN tags and IPv6 neighbour discovery (the IPv6 counterpart of ARP) are left out.',
        ],
      },
      {
        id: 'hops-table',
        type: 'diagram',
        title: 'Diagram: what changes at each hop',
        purpose:
          'Notice that the IP addresses are identical on both links, while the MAC addresses change completely when the packet crosses the router.',
        exhibit: {
          id: 'hop-headers',
          kind: 'table',
          title: 'Headers of the packet from host A (10.0.1.20) to server S (10.0.2.50)',
          columns: ['Link', 'Source MAC', 'Destination MAC', 'Source IP', 'Destination IP'],
          rows: [
            ['A to router (10.0.1.0/24)', 'MAC of A', 'MAC of the router on this side', '10.0.1.20', '10.0.2.50'],
            ['Router to S (10.0.2.0/24)', 'MAC of the router on that side', 'MAC of S', '10.0.1.20', '10.0.2.50'],
          ],
          caption: 'No NAT is involved. The router also decrements the TTL field of the IP header.',
        },
        alt: 'A table with two rows. First row, link from host A to the router on network 10.0.1.0/24: source MAC is that of A, destination MAC is that of the router on this side, source IP 10.0.1.20, destination IP 10.0.2.50. Second row, link from the router to server S on network 10.0.2.0/24: source MAC is that of the router on that side, destination MAC is that of S, and the source IP 10.0.1.20 and destination IP 10.0.2.50 are the same as in the first row.',
      },
      {
        id: 'addresses-and-routes',
        type: 'explanation',
        title: 'IP addresses, prefixes and routing',
        depths: {
          refresher: [
            '- An IPv4 address is 32 bits, written as four decimal bytes. **CIDR** notation `10.20.80.0/20` says that the first 20 bits are the network and the remaining 12 bits identify hosts: the block holds 2^12 = 4,096 addresses.',
            '- Special IPv4 ranges: **private** `10.0.0.0/8`, `172.16.0.0/12` (172.16 to 172.31 only), `192.168.0.0/16`; **loopback** `127.0.0.0/8`; **link-local** `169.254.0.0/16`. IPv6 has `::1` for loopback and `fc00::/7` for unique local addresses.',
            '- A host sends a packet **directly** if the destination is inside its own prefix, otherwise to its **default gateway**.',
            '- A router forwards by its **routing table**: among all routes whose prefix contains the destination it uses the one with the **longest prefix**; `0.0.0.0/0` is the default route.',
          ].join('\n'),
          foundational: [
            'An **IPv4 address** has 32 bits, shown as four numbers from 0 to 255. Part of the address says *which network* and the rest says *which host in it*. The **prefix length** tells where the split is. In **CIDR** notation `10.20.80.0/20`, the first 20 bits are the network, and the remaining 32 − 20 = 12 bits number the hosts: the block has 2^12 = 4,096 addresses, from `10.20.80.0` to `10.20.95.255`. A **subnet mask** is the same information written as an address (`255.255.240.0` for /20). Cutting a /16 into /20 blocks makes 2^(20−16) = 16 subnets.',
            '',
            '**Special ranges** every engineer should recognise:',
            '',
            '- **Private** (RFC 1918): `10.0.0.0/8`, `172.16.0.0/12` and `192.168.0.0/16`. They are not routed on the public internet, so every company reuses them. Reaching the internet needs **NAT** (next section). Two networks that use the same private range cannot be connected without renumbering or translation.',
            '- **Loopback**: all of `127.0.0.0/8`, normally `127.0.0.1` (`localhost`). Traffic never leaves the host, so a service bound only to loopback cannot be reached from outside its machine or container.',
            '- **Link-local**: `169.254.0.0/16`. A host that finds no address configuration gives itself one of these; routers do not forward it.',
            '- **IPv6** has 128-bit addresses with the same ideas: `::1` is loopback, `fe80::/10` link-local and `fc00::/7` unique local (the private equivalent).',
            '',
            '**Choosing where to send a packet.** A host compares the destination with its own prefix (RFC 1122, the local/remote decision). Inside the prefix: **direct delivery**, resolving the destination MAC with ARP. Outside: send the frame to the **default gateway**. A router has a **routing table** of entries "prefix → next hop or interface". For a destination, many entries can match, for example `0.0.0.0/0`, `10.20.0.0/16` and `10.20.100.0/24`. The router uses the **longest matching prefix**, the most specific route (RFC 4632). The default route `0.0.0.0/0` matches everything and is used only if nothing more specific matches.',
            '',
            '**Common misconceptions.** (1) `172.x.x.x` is not always private: only 172.16 to 172.31 is. (2) The loopback range is not just one address. (3) Route order in a table does not decide; the longest prefix does.',
          ].join('\n'),
          production: [
            'Plan address space before you need it. Cloud VPCs, VPN and peering connections need **non-overlapping** ranges; renumbering a live network is painful. Kubernetes with a VPC-native network plugin gives every pod an address from a subnet, so the subnet size caps the number of pods; cloud providers also reserve a few addresses in each subnet (the existing question on this uses five). When "I can reach the neighbour but not the server" occurs, check in this order: the host’s prefix length, its default gateway, the route table, and then firewall or security-group rules. A mask that is too wide makes the host ARP for destinations that are really remote; a missing route silently drops or blackholes traffic.',
          ].join('\n'),
        },
      },
      {
        id: 'worked-subnet-and-route',
        type: 'worked-example',
        title: 'Worked example: carve subnets and route three packets',
        problem:
          'A team gets the VPC block `10.20.0.0/16` and wants to cut it into equal `/20` subnets, one per zone and tier. It uses the sixth subnet (index 5, counting from 0) for application servers. A host in it, `10.20.84.7`, sends packets to `10.20.90.200`, to `10.20.100.3` and to `8.8.8.8`. The router’s table has the routes shown below. For each packet find where it goes.',
        assumptions: [
          'Routes: `10.20.0.0/16` → local network, `10.20.100.0/24` → VPN gateway, `0.0.0.0/0` → NAT gateway.',
          'The cloud provider reserves 5 addresses in every subnet.',
          'The host’s default gateway is the VPC router.',
        ],
        steps: [
          {
            text: 'Count the subnets: 2^(20 − 16) = 16 subnets of /20 inside the /16.',
            why: 'Every extra prefix bit halves the block, so 4 extra bits give 2^4 = 16 equal parts.',
            state: '16 subnets',
          },
          {
            text: 'Size of one subnet: 2^(32 − 20) = 4,096 addresses, so 4,096 − 5 = 4,091 are usable in this cloud.',
            why: 'The host bits are the 12 bits that remain after the prefix. The provider keeps 5 of them for itself, which matters when you size subnets for pods.',
            state: '4,096 addresses · 4,091 usable',
          },
          {
            text: 'Find the start of subnet index 5. A /20 block spans 16 values of the third octet (4,096 / 256), so subnet 5 starts at third octet 5 × 16 = 80, which gives `10.20.80.0/20`. Work out its last address.',
            why: 'Because the prefix cuts through the third octet, the blocks start at .0, .16, .32, .48, .64, .80 and so on. The last address is just below the start of the next block, .96.',
            learnerCompletes: true,
            state: '10.20.80.0/20 covers 10.20.80.0 to 10.20.95.255',
          },
          {
            text: 'Packet to `10.20.90.200`: it lies between 10.20.80.0 and 10.20.95.255, so it is inside the host’s own subnet. The host resolves the MAC address of 10.20.90.200 and delivers directly.',
            why: 'The local/remote decision compares the destination with the host’s own prefix, and does not involve the gateway.',
            state: 'direct delivery',
          },
          {
            text: 'Packet to `10.20.100.3`: outside the /20 (the third octet 100 is past 95), so it goes to the gateway. In the router’s table the routes `0.0.0.0/0`, `10.20.0.0/16` and `10.20.100.0/24` all contain it. The longest prefix is /24, so the VPN gateway is the next hop.',
            why: 'Several routes match, and the most specific one wins. If the /16 won, traffic meant for the remote site would be sent to a local network where no such host exists.',
            state: 'matches /0, /16, /24 → next hop: VPN gateway',
          },
          {
            text: 'Packet to `8.8.8.8`: it is in no private range, and only `0.0.0.0/0` contains it, so the next hop is the NAT gateway, which presents a public address to the internet.',
            why: 'The default route catches everything that no specific route covers; private addresses cannot be routed on the public internet, so NAT is needed.',
            state: 'matches /0 only → next hop: NAT gateway',
          },
        ],
        result:
          'The /16 holds 16 subnets of 4,096 addresses (4,091 usable). Subnet 5 is 10.20.80.0/20, covering 10.20.80.0 to 10.20.95.255. Of the three packets, the first is delivered directly, the second goes to the VPN gateway by the /24 route, and the third goes to the NAT gateway by the default route. The numbers were checked with Python’s `ipaddress` module.',
        incorrectApproach: {
          approach:
            'Read the routing table from top to bottom and use the first route that contains the destination, which is `10.20.0.0/16` for the packet to `10.20.100.3`.',
          whyItFails:
            'Routers do not rely on order; they choose the longest matching prefix. Taking the /16 sends traffic for the remote site into the local network. The same mistake explains why a /0 default route listed first does not capture everything.',
        },
      },
      {
        id: 'nat-explained',
        type: 'explanation',
        title: 'Network address translation',
        depths: {
          refresher: [
            '- **NAT** (usually NAPT) rewrites the source address and port of outbound packets to a public address and a chosen port, and keeps a **translation table** so that replies are rewritten back and delivered.',
            '- Hosts behind NAT can **open outbound connections**; an unsolicited **inbound** packet matches no entry and is dropped, unless a **port forwarding** rule maps a public port to a private host.',
            '- Table entries expire after an **idle timeout**. A connection that is silent for longer is forgotten without any packet, and the next packet on it fails or hangs.',
            '- Remedy for idle drops: **keepalives** at an interval shorter than the timeout, or a pool **idle or lifetime limit** that retires connections before the device does.',
          ].join('\n'),
          foundational: [
            'Private addresses (RFC 1918) cannot be used on the public internet, and public IPv4 addresses are scarce. A **NAT device** (a home router, a cloud NAT gateway, a Kubernetes node) sits between a private network and the internet and translates addresses (RFC 3022). The common form is **NAPT**, also called port address translation: many private hosts share one public address, and the device tells their connections apart by port.',
            '',
            'How it works for an outbound connection from `10.0.1.20:51514` to `203.0.113.9:443`:',
            '',
            '1. The packet reaches the NAT device. It picks a public address and port, for example `198.51.100.4:40001`, and **records the mapping** in its translation table.',
            '2. It rewrites the **source** address and port to the public ones and forwards the packet. The server sees a connection from `198.51.100.4:40001`.',
            '3. The reply comes back to `198.51.100.4:40001`. The device looks up the entry, rewrites the **destination** to `10.0.1.20:51514` and forwards it.',
            '',
            '**Consequences for backend engineers.**',
            '',
            '- **Inbound connections.** A packet arriving for a public port with no table entry is dropped. A host behind NAT is reachable from outside only with a **port-forwarding** rule (a static mapping of a public port to a private address and port) or a load balancer in front.',
            '- **Source address.** Servers see the NAT’s public address, not the private one. An allow-list at a partner must contain the NAT gateway’s public address, and a single address with a limited port range bounds the number of simultaneous connections to one destination.',
            '- **Idle timeouts.** The table cannot keep entries forever. If a TCP connection is idle longer than the device’s timeout, the entry is removed **silently**: neither side is told. The next packet finds no mapping and is dropped or answered with a reset, so the client typically hangs until its own read timeout fires. Fix it by sending **keepalives** at an interval clearly shorter than the timeout, or by having the connection pool retire idle connections earlier.',
            '',
            '**Common misconceptions.** (1) NAT is not a security boundary by itself: blocking unsolicited inbound traffic is a side effect of having no table entry, and a firewall is still needed. (2) The idle timeout is not a TCP feature; the connection is still open on both ends, only the middle forgot it. (3) A reset or an error message does not always appear; a silent drop is the typical symptom.',
          ].join('\n'),
          mechanism: [
            'Behavioural requirements for NATs handling TCP are in RFC 5382; REQ-5 requires that the established-connection idle timeout be at least 2 hours 4 minutes, but many devices are configured much lower in practice, and operating-system TCP keepalive defaults are usually hours. Because the default keepalive (often 2 hours) is longer than typical device timeouts, set keepalive options explicitly on long-lived connections, or use application-level heartbeats. Connection tracking in Linux (`conntrack`) is the same mechanism inside a host: its table has a limit, and a full table drops new connections.',
          ].join('\n'),
        },
      },
      {
        id: 'windows-explained',
        type: 'explanation',
        title: 'TCP flow control and congestion control',
        depths: {
          refresher: [
            '- A TCP sender may have at most **min(receiver window, congestion window)** bytes unacknowledged.',
            '- The **receiver window** (rwnd) is advertised by the receiver in every segment: it protects a **slow receiver** (**flow control**). Zero means "stop".',
            '- The **congestion window** (cwnd) is kept by the sender: it protects the **network** (**congestion control**). It starts small (**slow start**), grows with acknowledgements, and shrinks when loss signals congestion.',
            '- Consequence: a new connection is slow at first, and throughput on a long or lossy path is bound by window / round-trip time, not by link bandwidth. Reusing warm connections helps.',
          ].join('\n'),
          foundational: [
            'TCP sends data in segments and the receiver acknowledges them. The sender is allowed to have only a limited amount of data **in flight** (sent but not yet acknowledged). Two separate limits apply, and the sender obeys the smaller one:',
            '',
            '- **Flow control: the receiver window.** Every segment the receiver sends carries the amount of buffer space it has left, the **advertised window** (rwnd). If the application reads slowly and the buffer fills, the window shrinks and may reach zero, and the sender pauses (sending only occasional small probes). This protects a **slow receiver** from being overrun (RFC 9293).',
            '- **Congestion control: the congestion window.** The sender keeps its own limit, **cwnd**, to avoid overloading the **network** between the hosts. Nobody tells the sender the capacity of the path, so it probes. A new connection starts with a small window (RFC 5681 allows two to four segments; RFC 6928, an experimental specification, allows up to ten). In **slow start** the window grows with each acknowledgement, which roughly doubles it every round trip. Above a threshold the sender switches to **congestion avoidance**, which adds about one segment per round trip. When it detects loss, it takes this as a sign of congestion and **reduces** the window, and after a timeout it restarts from a small window.',
            '',
            '**Why you care.** The throughput of one connection is at most about **window / round-trip time**. A transfer on a new connection spends its first round trips with a small window, so short transfers over a long path never reach the link’s speed; the same transfer on a connection that already grew its window is faster. That is one more reason to **reuse connections** with pools and keep-alive instead of opening one per request, in addition to saving handshakes. And on a path with loss, adding bandwidth does nothing: the window is the limit, so look at retransmissions.',
            '',
            '**Common misconceptions.** (1) Flow control and congestion control are not the same thing: one protects the receiver, the other the network. (2) A fast link does not mean a fast new connection. (3) Loss costs more than one retransmission: the sender also shrinks its window.',
          ].join('\n'),
          mechanism: [
            'RFC 5681 Section 3.1: slow start increases cwnd by at most one sender maximum segment size (SMSS) for each acknowledgement that covers new data, so cwnd roughly doubles per round trip, until it reaches ssthresh or loss occurs; congestion avoidance then adds about one SMSS per round trip. Section 4.1 says that a sender that has been idle for longer than a retransmission timeout SHOULD reduce its window to the restart window, so the benefit of reuse is for connections used back to back. Worked numbers: with a 64 KiB window and 100 ms round trip time, a connection moves at most 65,536 bytes / 0.1 s = 655,360 bytes per second, about 5.2 Mbit/s, however fast the link is. To fill a 1 Gbit/s link at 100 ms round trip time the sender needs about 125 MB/s × 0.1 s = 12.5 MB in flight, the **bandwidth-delay product**. Modern stacks scale the window (RFC 7323 window scaling) and tune buffers automatically, but the principle holds.',
          ].join('\n'),
        },
        simplifications: [
          'Real congestion control has several variants (Reno, CUBIC, BBR) that differ in how they grow and shrink the window; the lesson describes the standard behaviour of RFC 5681.',
          'Fast retransmit, fast recovery and selective acknowledgements are left out.',
        ],
      },
      {
        id: 'recall-layers',
        type: 'recall',
        title: 'Recall: which layer owns which identifier',
        item: { kind: 'question', id: 'networking-transport-021' },
      },
      {
        id: 'apply-neighbour-and-gateway',
        type: 'application',
        title: 'Application: a neighbour and a server in another subnet',
        item: { kind: 'question', id: 'networking-transport-022' },
      },
      {
        id: 'apply-special-ranges',
        type: 'application',
        title: 'Application: addresses that are not public',
        item: { kind: 'question', id: 'networking-transport-023' },
      },
      {
        id: 'transfer-subnets',
        type: 'transfer',
        title: 'Transfer: checking a subnet plan with code',
        item: { kind: 'question', id: 'infra-delivery-006' },
        shift:
          'The lesson computed subnets by hand for a /16 block; here the same arithmetic is read from a Python script that plans a VPC for Pods.',
      },
      {
        id: 'recall-nat',
        type: 'recall',
        title: 'Recall: what NAT does with addresses and ports',
        item: { kind: 'question', id: 'networking-transport-019' },
      },
      {
        id: 'apply-nat-idle',
        type: 'application',
        title: 'Application: the first request after a quiet period hangs',
        item: { kind: 'question', id: 'networking-transport-020' },
      },
      {
        id: 'recall-windows',
        type: 'recall',
        title: 'Recall: who limits a TCP sender',
        item: { kind: 'question', id: 'networking-transport-017' },
      },
      {
        id: 'apply-slow-start',
        type: 'application',
        title: 'Application: why a fresh connection transfers slowly',
        item: { kind: 'question', id: 'networking-transport-018' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Four layers, four kinds of address: MAC (one link), IP (across networks), port (a socket on a host), and application names. Each layer wraps the data above it with a header.',
          'A host sends directly to destinations inside its prefix (resolving the MAC with ARP) and to the default gateway for everything else; routers rebuild the frame at every hop, so MAC addresses change and IP addresses do not.',
          'A /n prefix leaves 32 − n host bits: 2^(32−n) addresses. Private ranges are 10/8, 172.16/12 and 192.168/16; 127/8 is loopback; 169.254/16 is link-local.',
          'Routers choose the longest matching prefix, not the first route; 0.0.0.0/0 is the default route.',
          'NAT rewrites addresses and ports and keeps a table. Hosts behind it connect outward but cannot be reached without port forwarding, and idle entries are forgotten silently, so use keepalives or shorter pool idle limits.',
          'A TCP sender is limited by the receiver window (flow control) and the congestion window (congestion control). New connections start small, loss shrinks the window, and throughput is about window divided by round-trip time, so reuse warm connections.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-layers',
        'apply-neighbour-and-gateway',
        'apply-special-ranges',
        'transfer-subnets',
        'recall-nat',
        'apply-nat-idle',
        'recall-windows',
        'apply-slow-start',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against RFC 826, 1122, 4632, 3022, 5382, 5681, 9293 (fetched); subnet and route arithmetic re-run with Python ipaddress. Teaches every objective of nat and tcp-flow-congestion. Not verified: RFC 6928 and 7323 and 1918 not re-fetched; Linux conntrack remark; ethernet switch learning is taught but not assessed.',
      fingerprint: '1e03a269e4e1f206',
    },
  },
])
