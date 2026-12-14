import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-multi-region-ferry-platform',
  title: 'Ferry booking that survives the loss of a region',
  summary:
    'Keep a ferry operator selling and boarding through the loss of a cloud region: recovery targets, a capacity invariant protected through the failover, one writer at a time, failover and failback, and ports that work offline.',
  difficulty: 'expert',
  tags: ['multi-region', 'disaster-recovery', 'failover', 'rto-rpo', 'replication', 'offline-first', 'maritime'],
  relatedModules: ['system-design', 'distributed-systems', 'databases', 'sre'],
  estimatedMinutes: 90,
  sections: {
    problem: {
      brief:
        'Meltemi Lines, a fictional ferry operator, sells tickets for about 180 sailings a day between 40 ports in two countries: passengers, vehicles that take lane metres on the car deck, and cabins. Sales come from its website and app, from travel agents through an API, and from ticket offices in the ports, where passengers and vehicles are also checked in and boarded.\n\nEverything runs in one cloud region. Last August that region was unavailable for four hours on a Saturday: no tickets were sold, and ports boarded passengers from paper lists printed the night before. The board now asks for the platform to "run in two regions".\n\nDesign the booking platform so that it survives the loss of a region. Decide what "survive" has to mean first.',
      prompts: [],
      reference:
        "The throughput here is small: about one booking a second at the summer peak. What makes the problem hard is availability and correctness at the same time: a regional outage must not stop sales for hours, boarding must never depend on the cloud at all, and the capacity of a sailing must not be sold twice in normal operation; after a failover any double sale must be unlikely and resolved before departure. The decisions that matter are the recovery targets, which region may write each sailing's inventory at any moment, how a failover is decided and fenced, what asynchronous replication loses and how it is found, and how the ports keep working on their own. The simplest topology that meets the targets is the reference; more elaborate ones are compared with it.",
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm before designing, and say what you leave out.',
      prompts: [
        "Which operations change a sailing's capacity, and which channels perform them?",
        'What must still work in a port when nothing else does?',
        'What happens to bookings when a sailing is cancelled?',
      ],
      reference:
        '- **Search** sailings between two ports on a date, with free capacity per category (seats, cabins, lane metres for vehicles by length) and fares.\n- **Hold** capacity for 15 minutes while the customer pays; a hold reserves every dimension of the booking at once (a car and its four passengers).\n- **Book**: pay through an external payment provider, issue tickets with a reference, send them by e-mail.\n- **Change and cancel** bookings under the fare rules, returning capacity.\n- **Agents API**: travel agents hold and book with their own credentials and an idempotency key per request.\n- **Ports**: sell at the ticket office, check in passengers and vehicles, and board them by scanning tickets.\n- **Schedule changes**: when a sailing is cancelled or a smaller vessel replaces it, rebook or refund every affected booking and notify the customers.\n\nOut of scope unless asked: fare management and pricing rules, loyalty, freight bookings for lorries, crew and vessel operations, the accounting ledger.',
      rubric: [
        {
          id: 'dimensions',
          text: 'Treats capacity as several dimensions (seats, cabins, lane metres) reserved together',
          weight: 2,
          level: 'must',
        },
        {
          id: 'ports',
          text: 'Includes check-in and boarding in ports, not only online sales',
          weight: 2,
          level: 'must',
        },
        {
          id: 'schedule',
          text: 'Includes cancellation of a sailing as a bulk operation on many bookings',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'scope',
          text: 'States what is out of scope',
          weight: 1,
          level: 'must',
        },
      ],
    },
    nonFunctional: {
      brief:
        'State the non-functional requirements with numbers where you can, and rank them. In particular, turn "run in two regions" into targets.',
      prompts: [
        'How long may sales stop after a regional outage, and how many bookings may be lost?',
        'Which guarantee is absolute?',
        'What must keep working with no connection to the cloud at all?',
      ],
      reference:
        "- **No oversell:** in normal operation sold plus held never exceeds a sailing's capacity in any dimension. After a regional failover a temporary margin on every sailing makes a double sale unlikely, and reconciliation resolves any that remains before departure. This ranks first.\n- **Boarding is independent of the cloud:** every port can check in and board passengers for the next two days with no connection to either region.\n- **Regional outage targets** agreed with the board, given that the four-hour outage cost the sales of a summer Saturday and a day of complaints: sales resume within **30 minutes (RTO)**, and at most **one minute of bookings may be lost (RPO)**, provided every lost booking is found and resolved with the customer within a day.\n- **Availability** of booking outside regional outages: 99.9% a month.\n- **Latency:** search under about 800 ms at p99; hold and book under 2 seconds at p99, excluding the payment provider.\n- **Durability:** a confirmed booking survives any single failure within a region.\n\nRanking: no oversell, then boarding, then the regional targets. Stating the RPO honestly matters: with asynchronous replication it is not zero, and the plan has to say what happens to the bookings it loses.",
      rubric: [
        {
          id: 'targets',
          text: 'Turns the request into an RTO and an RPO, tied to the cost of the outage',
          weight: 3,
          level: 'must',
        },
        {
          id: 'no-oversell',
          text: 'Ranks no oversell first and says how it is protected through a failover',
          weight: 3,
          level: 'must',
        },
        {
          id: 'offline-ports',
          text: 'Requires boarding to work with no connection to the cloud',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lost-resolved',
          text: 'Accepts a non-zero RPO only with a plan to find and resolve the lost bookings',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    workload: {
      brief:
        'Assume: about 36,000 bookings on a peak summer day, 12% of them in the busiest hour, about 40 searches for every booking, and travel agents responsible for a third of bookings. Each booking changes about 8 rows. Ports check in and board up to 2,000 passengers per sailing.',
      prompts: [
        'What dominates: throughput, data volume, or something else?',
        'How much data must cross between regions?',
      ],
      reference:
        'The load is modest: about 1.2 bookings and 48 searches a second at the summer peak, a load that one PostgreSQL primary and a few service instances handle easily. Data volume is small too: a peak hour produces about 70 MB of changed rows. Nothing here calls for sharding or multi-writer databases. What dominates is the **cost of unavailability** in a seasonal business, the **invariant on capacity**, and the **ports**, which work at sea level with unreliable links. The design effort goes to failover, ownership and offline operation, not to scale.',
      rubric: [
        {
          id: 'modest',
          text: 'Recognises that throughput and data volume are modest and do not drive the design',
          weight: 2,
          level: 'must',
        },
        {
          id: 'drivers',
          text: 'Names availability, the capacity invariant and the ports as the real drivers',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    capacity: {
      brief:
        'Estimate the peak load, the replication traffic, what a regional failure can lose, the recovery time, and what synchronous replication would cost. Work through the steps below.',
      prompts: ['Which of these numbers changes the design, and which only confirms it?'],
      reference:
        'The peak is about 1.2 bookings a second, and replication carries about 20 KB a second of row data (the WAL is several times larger with index entries and full-page images, still negligible): neither shapes the design. At a 3-second lag a regional failure loses about 4 bookings at peak, which is within the one-minute RPO but is 4 paying customers whose payment may have gone through. The recovery budget of about 24 minutes meets the 30-minute RTO only if the decision is quick and the standby can scale in time, so those two steps deserve the engineering effort. Synchronous replication across regions would add about 75 ms to every booking to protect about 4 bookings per regional outage at peak, and would make booking depend on the second region; it is not worth it here.',
      rubric: [
        {
          id: 'rpo-count',
          text: 'Converted replication lag into bookings lost at peak',
          weight: 2,
          level: 'must',
        },
        {
          id: 'rto-budget',
          text: 'Built the RTO from its steps and saw which steps dominate',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'sync-cost',
          text: 'Weighed the latency and dependency of synchronous replication against what it protects',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief:
        'Define the external API for search, holds, bookings and changes, the agents API, and the contract between the central platform and the port systems.',
      prompts: [
        'How does a client or agent retry safely, including across a failover?',
        'What do the ports receive, and how do they report boarding?',
      ],
      reference:
        '**External**\n\n```\nGET  /sailings?from=PIR&to=JTR&date=2027-08-14\nPOST /holds                Idempotency-Key: 9b1f...\n  { sailingId, passengers: [...], vehicles: [{lengthCm, type}], cabins: [...] }\n  -> 201 { holdId, expiresAt, amount }\nPOST /holds/{holdId}/booking   Idempotency-Key: 9b1f...-pay\n  { paymentToken } -> 201 { bookingRef, tickets } | 202 { status: "PAYMENT_PENDING" }\nGET  /bookings/{bookingRef}\nPOST /bookings/{bookingRef}/cancellation\n```\n\nAgents use the same operations with client credentials and must send an idempotency key. Keys are stored with the hold or booking, in the database that replicates, so that a retry after a failover finds the original result **if it was replicated**; if it was not, the retry creates a new hold, and the reconciliation after failover must recognise the pair.\n\n**Ports.** Each port runs a local check-in server. It pulls a **manifest** for sailings departing in the next 48 hours (bookings, tickets, vehicle details) as a stream of changes with a position, so it can resume after a disconnection, and it pushes **boarding events** (`ticketId, scannedAt, gate`) with their own ids, so that a repeated upload is harmless. Offline sales in a port are limited to a capacity quota that the central platform has allocated to that port for each sailing. Tickets carry a signature that the port verifies with the platform\'s public key, so a valid ticket sold centrally after the port lost its link can still board, and is flagged for upload. After a regional failover each port resyncs its manifest in full from region B, because stream positions from region A are not valid there.',
      rubric: [
        {
          id: 'idempotent',
          text: 'Makes holds and bookings idempotent for clients and agents',
          weight: 2,
          level: 'must',
        },
        {
          id: 'failover-retry',
          text: 'Considers what an idempotent retry finds after a failover that lost the original',
          weight: 2,
          level: 'staff',
        },
        {
          id: 'port-contract',
          text: 'Defines a resumable manifest feed and idempotent boarding uploads for ports',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'offline-quota',
          text: 'Bounds offline sales in a port with an allocated quota',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    dataModel: {
      brief: 'Define the inventory and booking data, and say which region may write each piece of it at any moment.',
      prompts: [
        'How is the capacity invariant enforced?',
        'Which data is global, which belongs to a sailing, and which to a port?',
      ],
      reference:
        "**Booking database (PostgreSQL)**\n\n- `sailing_capacity(sailing_id, dimension, capacity, held, sold, port_quota, margin, version)`: one row per dimension (seats, cabins by type, lane metres), with `CHECK (held + sold + port_quota <= capacity)`.\n- `holds(id, sailing_id, client_id, expires_at, idempotency_key, ...)` with `UNIQUE (client_id, idempotency_key)` and `hold_items(hold_id, dimension, quantity)`. An expiry job holding the write lease releases expired holds by decrementing `held`.\n- `bookings(ref, sailing_id, client_id, status, idempotency_key, payment_ref, ...)` with `UNIQUE (client_id, idempotency_key)` and `tickets(id, booking_ref, ...)`.\n- `port_allocations(sailing_id, port_id, dimension, quantity, used, released_at)` for offline sales; allocating one increments `port_quota` in the same transaction.\n- `outbox(...)` for e-mails, port manifests and analytics.\n\n**Enforcing the invariant.** A hold runs one transaction that updates every dimension it needs with `UPDATE sailing_capacity SET held = held + :q WHERE sailing_id = :s AND dimension = :d AND held + sold + port_quota + margin + :q <= capacity`, and rolls back if any of them updates no row. The check constraint is the last line of defence.\n\n**Write ownership.** At any moment exactly one region's primary accepts writes for all of this data; the other region holds an asynchronous replica. Reference data (ports, vessels, fares) changes rarely and is written in the same place. Ports own their offline sales within their quota and their boarding events, and upload both.",
      rubric: [
        {
          id: 'invariant-sql',
          text: 'Enforces the capacity invariant atomically across dimensions, with a constraint as backstop',
          weight: 3,
          level: 'must',
        },
        {
          id: 'one-writer',
          text: 'States that exactly one region writes inventory at any moment',
          weight: 3,
          level: 'must',
        },
        {
          id: 'port-data',
          text: 'Separates what ports own (quota sales, boarding) from what the centre owns',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: both regions, how traffic reaches them, where the booking data is written and replicated, how ports work, and the payment provider.',
      prompts: [
        'What runs in the second region while the first is healthy?',
        'Who decides to fail over, and what stops the old region from writing?',
        'How do ports keep boarding during any outage?',
      ],
      reference:
        "**Active-passive with a warm standby, and ports that work offline.**\n\n- **Region A (primary):** API gateway, booking service, port sync service, payment adapter and outbox relay, all with several instances across zones; PostgreSQL primary with two synchronous standby candidates **in the other zones of the same region** (`synchronous_standby_names = 'ANY 1 (s1, s2)'`), managed by a high-availability manager whose leader lock lives in a consensus store across the three zones, so a zone failure loses nothing, a single lost standby does not block commits, and the old primary is fenced when another is promoted.\n- **Region B (warm standby):** the same services deployed at the same version but scaled down to about a quarter; an **asynchronous replica** of the booking database; replicated object storage for tickets; secrets and configuration deployed by the same pipeline.\n- **Traffic steering:** a DNS name with a 60-second lifetime pointing at region A. Moving it is a decision taken by the on-call engineer from a runbook, not by an automatic health check.\n- **Write lease:** region A's services and jobs write only while they hold a lease renewed every few seconds from a small consensus store in three locations (one in each region and one elsewhere), so it survives the loss of A. If A is cut off, its writers stop within one lease period, whether or not anyone can reach A. The holder times its lease on a monotonic clock from when it sent the renewal, opens the transaction first and, inside it, checks that more than the transaction timeout plus a safety margin remains on the lease; the database enforces `transaction_timeout` (PostgreSQL 17) from BEGIN, so a pause anywhere after the check still ends the transaction before the lease expires. On earlier versions statement and idle-in-transaction timeouts do not bound a whole transaction, so the writer also caps statements per transaction and aborts itself at a deadline. This is a timing argument that assumes bounded clock-rate drift, not a fencing token: a stale write can only land in A's own database, which is why A's post-fork changes are extracted and reconciled. The promoter waits the full lease period plus an allowance for clock-rate drift, timed on its own clock from the revocation. Every writer in A holds the lease: the booking and port sync services, the outbox relay and scheduled jobs; jobs scheduled inside the database are disabled. B's writers acquire the lease before their first write, so failback can revoke it the same way. The lease store is new infrastructure and a dependency for every write.\n- **Failover:** revoke A's lease and wait until it has certainly expired, apply what can reach A (remove it from DNS and the gateways, revoke its database credentials, stop its primary), then promote the replica in B, grant the write lease to B's writers and set the margin on every sailing before B accepts writes; then switch DNS and scale B. Steps that could not reach A are completed and checked before A rejoins, and A's database never restarts as a primary without an operator. Agents and port servers follow the same DNS name.\n- **Ports:** a local check-in server per port with the manifests for the next 48 hours and an offline sales quota per sailing. Boarding never calls the cloud.\n- **Payment provider:** called with an idempotency key derived from the client's idempotency key for the booking request, which the client resends after a failover, so a retry that lost its hold still reaches the original payment instead of charging twice; the booking reference goes in the payment's metadata so that payments for bookings lost in a failover can be found. If the provider refuses a retry as a key mismatch, the service treats it as 'payment exists', does not charge, and hands it to reconciliation. The service authorises first, converts the hold to a booking in one transaction, then captures; an authorisation for a hold that expired, or for a booking lost in failover, is voided if uncaptured and refunded if captured.\n\nActive-active is not needed to meet a 30-minute RTO and would bring a second writer for inventory, which the capacity invariant cannot tolerate without dividing ownership. It is kept as a variant for when the targets or regulation change.",
      rubric: [
        {
          id: 'standby',
          text: 'Keeps a warm standby with the same version deployed and a replica of the data',
          weight: 2,
          level: 'must',
        },
        {
          id: 'decision-fence',
          text: 'Makes failover a deliberate decision and fences the old region before promoting',
          weight: 3,
          level: 'must',
        },
        {
          id: 'zone-first',
          text: 'Handles zone failures inside the region separately from regional failure',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'ports-offline',
          text: 'Makes ports independent of the cloud for boarding and bounded offline sales',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'simplest',
          text: 'Justifies the simplest topology that meets the targets and says when active-active would be needed',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    technology: {
      brief:
        'Choose the technologies for the booking store, replication, traffic steering and the port servers, and justify each against an alternative.',
      prompts: ['Why not a globally distributed database?', 'What runs in a port?'],
      reference:
        '- **PostgreSQL** with streaming replication: synchronous standbys in the other zones and an asynchronous replica in region B. The invariant needs transactions and check constraints; the volume needs nothing more. A **globally distributed database** with consensus across regions would give a zero RPO and automatic failover at the cost of a cross-region round trip on every write and a much more complex platform; at this scale and with these targets it is not justified.\n- **DNS-based traffic steering** with a short record lifetime. Some resolvers and clients keep records longer than their lifetime, so the gateway in a fenced region also refuses traffic. A global anycast load balancer would switch faster and adds a dependency of its own.\n- **Port servers:** a small application with an embedded database (SQLite or a local PostgreSQL) on a resilient machine in each port, with a UPS and two network links where possible.\n- **Infrastructure as code and one deployment pipeline** for both regions, so the standby cannot drift.\n- **Outbox relay** to a broker or a simple polling publisher: e-mails and port manifests are at-least-once and deduplicated by id.',
      rubric: [
        {
          id: 'db-choice',
          text: 'Justifies a transactional store and weighs a globally distributed database honestly',
          weight: 2,
          level: 'must',
        },
        {
          id: 'dns-limits',
          text: 'Knows the limits of DNS failover (cached records) and adds a second barrier',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'no-drift',
          text: 'Deploys both regions from one pipeline to prevent drift',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    scaling: {
      brief: 'Explain how the design copes with the summer peak and with growth, and what breaks first.',
      prompts: ['Where does contention appear?', 'What would make you reconsider active-active?'],
      reference:
        "At about one booking a second the platform is far from any database limit. Contention appears on **a few sailings**: the last ferry before a holiday weekend, where many holds target the same capacity rows. The conditional update keeps the rows locked only for the statement, which is enough at this rate; if it were not, capacity could be split into buckets as for a stadium on-sale. Search is served from the primary's read replicas or a cache of availability that is refreshed every few seconds and never decides a hold.\n\nGrowth that would change the topology is not load but **latency or regulation**: if the operator expands to routes far from both regions, or a country requires its bookings to be stored locally, active-active with a home region per route becomes worth its cost.",
      rubric: [
        {
          id: 'hot-sailings',
          text: 'Identifies a few hot sailings as the contention point',
          weight: 2,
          level: 'must',
        },
        {
          id: 'cache-not-arbiter',
          text: 'Uses caches for search only, never to decide a hold',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reconsider',
          text: 'Names latency or regulation, not load, as the reason for active-active',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    consistency: {
      brief:
        'State the consistency model within a region, across regions, and between the centre and the ports. Explain what happens to the capacity invariant during and after a failover.',
      prompts: [
        'What does region B know about bookings at the moment it is promoted?',
        'How do offline port sales and central sales avoid selling the same space?',
      ],
      reference:
        "**Within the primary region** holds and bookings are serialisable per capacity row through conditional updates, and durable across zones through the synchronous standby.\n\n**Across regions** replication is asynchronous, so region B is a few seconds behind. At promotion it lacks the last few seconds of holds and bookings. Those bookings are paid for, but B does not know about them, so **B undercounts sold capacity** and could sell the same space again. Two guards narrow the gap:\n- After a failover, **every** sailing sells with a **safety margin** (for example the larger of 2 seats and 1% per dimension, and 10 lane metres) until reconciliation clears it. The margin only affects nearly full sailings, and it makes a double sale unlikely rather than impossible: several lost car bookings on one sailing can exceed it.\n- **Reconciliation** finds the lost bookings from the payment provider (payments whose booking reference B does not know) and from the port servers, whose manifests may already contain bookings that never reached B.\n\n**Ports** sell offline only from a **quota** the centre has subtracted from the sailing's capacity in advance, so the two never sell the same space. Unused quota returns to central sale only when the port releases it (it stops selling and confirms); an offline port keeps its quota until departure. After a failover, reconciliation compares each port's quota record with B's and re-subtracts any lost allocation. Boarding events are facts uploaded later; scanning one ticket twice in different ports is detected on upload.",
      rubric: [
        {
          id: 'async-gap',
          text: 'Explains that the promoted region undercounts sold capacity and why that threatens the invariant',
          weight: 3,
          level: 'must',
        },
        {
          id: 'margin-recon',
          text: 'Guards the gap with a temporary margin and reconciliation from the provider and the ports',
          weight: 3,
          level: 'staff',
        },
        {
          id: 'quota',
          text: 'Separates offline port sales from central sales with a pre-allocated quota',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    failure: {
      brief:
        "Walk through the failure modes: a zone, a whole region, the network between regions, the payment provider, a port's link, and the failover procedure itself.",
      prompts: [
        'What happens to a payment in flight when the region fails?',
        'What if region A comes back while B is primary?',
        'What if the failover itself fails?',
      ],
      reference:
        "- **Zone failure:** the high-availability manager promotes a synchronous standby in another zone and fences the old primary; nothing committed is lost, and region B's replica follows the new timeline. Regional failover is not involved.\n- **Region failure:** the runbook: confirm from several vantage points for about five minutes, let A's write lease expire, promote B's replica, grant the write lease to B's writers and set the margin on every sailing before B accepts writes; then switch DNS and scale B, and start reconciliation. Customers with a payment in flight see a timeout; their retry either finds the booking (if it replicated) or creates a new hold, and reconciliation pairs the payment with it or refunds it.\n- **A returns while B is primary:** A has no write lease, so its services cannot write, and its database does not restart as a primary on its own. Its unreplicated bookings are extracted from a snapshot of its data first; then it is rebuilt as a replica of B with `pg_rewind` or a base backup; the extracted bookings are reconciled and resolved with customers; failback happens in a quiet window with the same steps.\n- **Network partition between regions:** replication lags but both regions are healthy; A still reaches the lease store's third location, keeps a majority and keeps writing; nothing fails over. Flush lag is alerted.\n- **A loses its lease quorum but is otherwise healthy** (cut off from B and from the third location while customers still reach it): A stops writing by design, turning a network fault into a sales outage rather than risking two writers. It is alerted (\"A has lost its write lease\") and treated as a regional outage for the failover decision, since B and the third location still hold a majority.\n- **Payment provider slow or down:** holds wait in PAYMENT_PENDING within their expiry; a provider outage is not a reason for regional failover.\n- **Port link down:** the port works from its manifest and quota; boarding events and offline sales upload when the link returns.\n- **Failover fails** because of drift (a secret, a feature flag or a version missing in B): only drills find this. A drill every quarter moves real traffic to B for an hour.",
      rubric: [
        {
          id: 'zone-vs-region',
          text: 'Separates zone failure (no loss, automatic) from regional failure (deliberate, some loss)',
          weight: 2,
          level: 'must',
        },
        {
          id: 'in-flight',
          text: 'Handles payments in flight across a failover',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'returning-region',
          text: 'Prevents the returning region from writing, extracts its unreplicated bookings first, and rebuilds it as a replica',
          weight: 3,
          level: 'must',
        },
        {
          id: 'drills',
          text: 'Relies on regular drills to find drift',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    security: {
      brief: 'Consider the threats to bookings, agents, payments, ports and the failover procedure itself.',
      prompts: ['Who may trigger a failover?', 'What do port servers hold, and what if one is stolen?'],
      reference:
        "- **Failover is a privileged action:** two people from the on-call rota confirm it; the runbook's automation runs with credentials that are used for nothing else; every step is logged.\n- **Failover tooling lives outside region A:** the automation, its credentials, operator sign-in, the lease store and the pipeline must all work without A, and use data-plane operations rather than a control plane that may be degraded. Every drill exercises them.\n- **Agents** authenticate with client credentials per agency, scoped to their own bookings, with rate limits.\n- **Customers** reach only their own bookings; booking references are not credentials, so changing a booking also needs the e-mail or a login.\n- **Payment data:** the platform holds provider tokens only, never card numbers.\n- **Port servers** hold personal data (names, sometimes document numbers) for 48 hours of sailings: encrypted disks, local accounts per agent, manifests purged after departure once boarding events and sales are uploaded, and a way to revoke a stolen server's credentials centrally.\n- **Secrets in region B** are deployed by the same pipeline and rotated together with region A's.",
      rubric: [
        {
          id: 'failover-privileged',
          text: 'Treats failover as a privileged, audited action',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'port-data',
          text: 'Protects personal data on port servers and limits how long they hold it',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'object-level',
          text: 'Enforces that customers and agents reach only their own bookings',
          weight: 2,
          level: 'must',
        },
      ],
    },
    monitoring: {
      brief:
        'Say what you would measure and alert on, technically and for the business, including whether the standby would work.',
      prompts: [
        'How do you know region B could take over right now?',
        'How do you know nothing was oversold after a failover?',
      ],
      reference:
        "- **Flush lag** to B (WAL not yet durable there) in seconds, alerted above 30 seconds: it is the current RPO. **Replay lag** separately: it adds to the time a promotion takes and to the staleness of reads on B.\n- **Standby readiness:** the same version and configuration in both regions (compared by the pipeline), a synthetic booking against B's read path every few minutes, and the date of the last successful drill.\n- **Sales:** holds and bookings per minute against the same time last week; a sudden drop on all channels is often the first sign of a regional problem.\n- **Invariant checks:** sold plus held per dimension against capacity for every sailing, every few minutes, alerting on any breach.\n- **Ports:** time since each port server last synced, and boarding uploads pending.\n- **After a failover:** payments without a booking, bookings found in port manifests but not centrally, and the safety margins still applied.",
      rubric: [
        {
          id: 'lag-is-rpo',
          text: 'Monitors flush lag as the current RPO and replay lag as added recovery time',
          weight: 2,
          level: 'must',
        },
        {
          id: 'standby-ready',
          text: 'Measures whether the standby could take over, not only whether it is up',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'invariant-check',
          text: 'Checks the capacity invariant continuously',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    cost: {
      brief: 'Compare the cost of the options with what an outage costs. All prices here are fictional.',
      prompts: [
        'What does each option cost per month, and what does it buy?',
        'What is the cheapest option that meets the targets?',
      ],
      reference:
        'With fictional prices: the single region costs about **€20,000 a month**. A warm standby at a quarter of the capacity adds about **€6,000**, plus engineering time for drills and a small consensus store in a third location for the write lease. Active-active at full capacity in both regions would add about **€20,000**, plus the work of dividing ownership and handling cross-region bookings. Restoring from backups in another region adds about **€1,000** but cannot meet a 30-minute RTO.\n\nAgainst that, the four-hour outage lost the sales of a summer Saturday and cost a day of complaints. A warm standby pays for itself if it prevents one such outage every few years, and the port servers prevent the worst part of the outage, boarding on paper, for a fraction of the cost.\n\nThe largest ongoing cost is not infrastructure but **keeping the standby real**: one pipeline for both regions, quarterly drills, and the reconciliation tooling.',
      rubric: [
        {
          id: 'compare',
          text: "Compares the options' costs with the cost of an outage",
          weight: 2,
          level: 'must',
        },
        {
          id: 'cheapest-sufficient',
          text: 'Chooses the cheapest option that meets the targets',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'ops-cost',
          text: 'Counts drills and tooling as the main ongoing cost',
          weight: 2,
          level: 'senior',
        },
      ],
    },
  },
  capacity: {
    givens: [
      {
        label: 'Bookings on a peak summer day',
        value: '36,000',
      },
      {
        label: "Share of the day's bookings in the busiest hour",
        value: '12%',
      },
      {
        label: 'Searches per booking',
        value: '40',
      },
      {
        label: 'Database rows changed per booking',
        value: '8',
      },
      {
        label: 'Average size of one replicated row change',
        value: '2 KB (2,000 bytes)',
      },
      {
        label: 'Replication lag to the second region at peak',
        value: '3 seconds',
      },
      {
        label: 'Time to confirm a regional outage and decide',
        value: '8 minutes',
      },
      {
        label: 'Time to fence the failed region and promote the replica',
        value: '3 minutes',
      },
      {
        label: 'Time to scale the standby to full capacity',
        value: '12 minutes',
      },
      {
        label: 'DNS record lifetime',
        value: '1 minute',
      },
      {
        label: 'Commits per booking (hold, confirmation, tickets)',
        value: '3',
      },
      {
        label: 'Round trip between the two regions',
        value: '25 ms',
      },
    ],
    steps: [
      {
        id: 'peak-bookings',
        prompt: 'How many bookings per second arrive in the busiest hour?',
        unit: 'bookings/second',
        expected: 1.2,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '36,000 × 12% = 4,320 bookings in the busiest hour. 4,320 ÷ 3,600 = **1.2 bookings/second**.',
      },
      {
        id: 'peak-searches',
        prompt: 'How many searches per second does that hour bring?',
        unit: 'searches/second',
        expected: 48,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '1.2 bookings/second × 40 searches = **48 searches/second**.',
      },
      {
        id: 'replication-rate',
        prompt: 'How much booking data must be replicated to the second region per second at peak?',
        unit: 'KB/second',
        expected: 19.2,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '1.2 bookings/second × 8 rows × 2 KB = **19.2 KB/second**. Negligible for any link between regions.',
      },
      {
        id: 'lost-bookings',
        prompt: 'If the primary region fails at peak, how many bookings could be missing from the second region?',
        unit: 'bookings',
        expected: 3.6,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '1.2 bookings/second × 3 seconds of lag = **3.6, so about 4 bookings**. Few, but each is a customer who may have paid.',
      },
      {
        id: 'rto-budget',
        prompt: 'Adding up the steps of the failover, how long until sales resume for everyone?',
        unit: 'minutes',
        expected: 24,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '8 + 3 + 12 + 1 = **24 minutes**, within the 30-minute RTO. Deciding and scaling take 20 of the 24 minutes, so those are the steps to improve. Scaling need not block the DNS switch: a warm standby serves at reduced capacity at once, so most sales can resume after about 12 minutes if a quarter of the capacity covers the peak.',
      },
      {
        id: 'sync-cost',
        prompt: 'If replication to the second region were synchronous, how much time would it add to each booking?',
        unit: 'ms',
        expected: 75,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '3 commits × 25 ms = **75 ms per booking**, at least, and every booking would then also depend on the second region being reachable.',
      },
    ],
  },
  variants: [
    {
      id: 'active-passive',
      title: 'Active-passive with a warm standby and offline ports',
      graph: {
        nodes: [
          {
            id: 'client',
            kind: 'client',
            label: 'Customers and travel agents',
            pos: [0, 200],
          },
          {
            id: 'dns',
            kind: 'load-balancer',
            label: 'DNS traffic steering (manual switch)',
            pos: [200, 200],
          },
          {
            id: 'gw-a',
            kind: 'api-gateway',
            label: 'Region A gateway',
            pos: [400, 100],
            instances: 3,
          },
          {
            id: 'booking-a',
            kind: 'service',
            label: 'Region A booking service',
            pos: [600, 100],
            instances: 4,
          },
          {
            id: 'db-a',
            kind: 'sql-db',
            label: 'Region A booking DB primary',
            pos: [800, 100],
          },
          {
            id: 'db-a-standby',
            kind: 'replica',
            label: 'Synchronous standby (other zone)',
            pos: [800, 0],
          },
          {
            id: 'gw-b',
            kind: 'api-gateway',
            label: 'Region B gateway (scaled down)',
            pos: [400, 320],
            instances: 2,
          },
          {
            id: 'booking-b',
            kind: 'service',
            label: 'Region B booking service (scaled down)',
            pos: [600, 320],
            instances: 2,
          },
          {
            id: 'db-b',
            kind: 'replica',
            label: 'Region B asynchronous replica',
            pos: [800, 320],
          },
          {
            id: 'portsync',
            kind: 'service',
            label: 'Port sync service',
            pos: [600, 210],
            instances: 2,
          },
          {
            id: 'ports',
            kind: 'worker',
            label: 'Port check-in servers (offline-capable)',
            pos: [1000, 210],
            instances: 40,
          },
          {
            id: 'psp',
            kind: 'external',
            label: 'Payment provider',
            pos: [1000, 0],
          },
          {
            id: 'portsync-b',
            kind: 'service',
            label: 'Region B port sync (scaled down)',
            pos: [600, 420],
            instances: 1,
          },
          {
            id: 'lease',
            kind: 'external',
            label: 'Write lease store (consensus, three locations)',
            pos: [200, 450],
            instances: 3,
          },
          {
            id: 'mon',
            kind: 'monitoring',
            label: 'Lag, readiness, invariant checks',
            pos: [400, 520],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'client',
            to: 'dns',
            kind: 'sync',
            label: 'HTTPS',
          },
          {
            id: 'e2',
            from: 'dns',
            to: 'gw-a',
            kind: 'sync',
            label: 'all traffic',
          },
          {
            id: 'e3',
            from: 'dns',
            to: 'gw-b',
            kind: 'sync',
            label: 'after failover',
          },
          {
            id: 'e4',
            from: 'gw-a',
            to: 'booking-a',
            kind: 'sync',
          },
          {
            id: 'e5',
            from: 'gw-b',
            to: 'booking-b',
            kind: 'sync',
          },
          {
            id: 'e6',
            from: 'booking-a',
            to: 'db-a',
            kind: 'sync',
            label: 'conditional updates',
          },
          {
            id: 'e7',
            from: 'db-a',
            to: 'db-a-standby',
            kind: 'replication',
            label: 'sync',
          },
          {
            id: 'e8',
            from: 'db-a',
            to: 'db-b',
            kind: 'replication',
            label: 'async, about 3 s',
          },
          {
            id: 'e9',
            from: 'booking-b',
            to: 'db-b',
            kind: 'sync',
            label: 'reads; writes after promotion',
          },
          {
            id: 'e10',
            from: 'booking-a',
            to: 'psp',
            kind: 'sync',
            label: 'idempotency key, booking ref',
          },
          {
            id: 'e11',
            from: 'portsync',
            to: 'db-a',
            kind: 'sync',
            label: 'manifest changes',
          },
          {
            id: 'e12',
            from: 'ports',
            to: 'portsync',
            kind: 'sync',
            label: 'pull manifests, push boarding',
          },
          {
            id: 'e13',
            from: 'mon',
            to: 'db-b',
            kind: 'observes',
          },
          {
            id: 'e14',
            from: 'mon',
            to: 'booking-a',
            kind: 'observes',
          },
          {
            id: 'e15',
            from: 'booking-b',
            to: 'psp',
            kind: 'sync',
            label: 'after failover',
          },
          {
            id: 'e16',
            from: 'portsync-b',
            to: 'db-b',
            kind: 'sync',
            label: 'after failover',
          },
          {
            id: 'e17',
            from: 'ports',
            to: 'portsync-b',
            kind: 'sync',
            label: 'after failover, full resync',
          },
          {
            id: 'e18',
            from: 'booking-a',
            to: 'lease',
            kind: 'sync',
            label: 'renew write lease',
          },
          {
            id: 'e19',
            from: 'portsync',
            to: 'lease',
            kind: 'sync',
            label: 'renew write lease',
          },
        ],
      },
      whenToPrefer:
        'The targets are minutes of downtime and seconds of data loss, the load fits one primary, and the data has an invariant that needs one writer. This is the reference: the cheapest option that meets a 30-minute RTO and a one-minute RPO.',
      tradeoffs:
        'A failover takes about 24 minutes and a person (about 12 until most sales resume), and loses a few seconds of bookings that must be reconciled. The standby costs money while idle and is only as good as the last drill, and the write lease store is a dependency for every write.',
    },
    {
      id: 'restore-elsewhere',
      title: 'One region, with backups restorable in another region',
      graph: {
        nodes: [
          {
            id: 'client',
            kind: 'client',
            label: 'Customers and travel agents',
            pos: [0, 120],
          },
          {
            id: 'gw',
            kind: 'api-gateway',
            label: 'API gateway',
            pos: [200, 120],
            instances: 3,
          },
          {
            id: 'booking',
            kind: 'service',
            label: 'Booking service',
            pos: [400, 120],
            instances: 4,
          },
          {
            id: 'db',
            kind: 'sql-db',
            label: 'Booking DB primary',
            pos: [600, 120],
          },
          {
            id: 'standby',
            kind: 'replica',
            label: 'Synchronous standby (other zone)',
            pos: [600, 0],
          },
          {
            id: 'backup',
            kind: 'object-storage',
            label: 'Base backups and WAL archive, copied to region B',
            pos: [800, 120],
          },
          {
            id: 'ports',
            kind: 'worker',
            label: 'Port check-in servers (offline-capable)',
            pos: [600, 260],
            instances: 40,
          },
          {
            id: 'psp',
            kind: 'external',
            label: 'Payment provider',
            pos: [800, 0],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'client',
            to: 'gw',
            kind: 'sync',
          },
          {
            id: 'e2',
            from: 'gw',
            to: 'booking',
            kind: 'sync',
          },
          {
            id: 'e3',
            from: 'booking',
            to: 'db',
            kind: 'sync',
          },
          {
            id: 'e4',
            from: 'db',
            to: 'standby',
            kind: 'replication',
            label: 'sync',
          },
          {
            id: 'e5',
            from: 'db',
            to: 'backup',
            kind: 'replication',
            label: 'WAL archiving',
          },
          {
            id: 'e6',
            from: 'ports',
            to: 'booking',
            kind: 'sync',
            label: 'manifests, boarding',
          },
          {
            id: 'e7',
            from: 'booking',
            to: 'psp',
            kind: 'sync',
          },
        ],
      },
      whenToPrefer:
        'The business can accept hours without online sales in a regional outage, as long as ports keep boarding. It is the cheapest option and protects the data; with offline ports it already removes the worst part of last August.',
      tradeoffs:
        'Restoring a region takes hours: building the environment, restoring the database, testing. It does not meet a 30-minute RTO, and an untested restore may not work at all.',
    },
    {
      id: 'active-active-home-region',
      title: 'Active-active with a home region per route',
      graph: {
        nodes: [
          {
            id: 'client',
            kind: 'client',
            label: 'Customers and travel agents',
            pos: [0, 200],
          },
          {
            id: 'steer',
            kind: 'load-balancer',
            label: 'Global routing by route ownership',
            pos: [200, 200],
            instances: 2,
          },
          {
            id: 'booking-a',
            kind: 'service',
            label: 'Region A booking service (Greek routes)',
            pos: [450, 80],
            instances: 4,
          },
          {
            id: 'booking-b',
            kind: 'service',
            label: 'Region B booking service (Italian routes)',
            pos: [450, 320],
            instances: 4,
          },
          {
            id: 'db-a',
            kind: 'sql-db',
            label: 'Region A DB, primary for Greek routes',
            pos: [700, 80],
          },
          {
            id: 'db-b',
            kind: 'sql-db',
            label: 'Region B DB, primary for Italian routes',
            pos: [700, 320],
          },
          {
            id: 'directory',
            kind: 'nosql-db',
            label: 'Route ownership directory',
            pos: [450, 200],
          },
          {
            id: 'ports',
            kind: 'worker',
            label: 'Port check-in servers (offline-capable)',
            pos: [950, 200],
            instances: 40,
          },
          {
            id: 'psp',
            kind: 'external',
            label: 'Payment provider',
            pos: [950, 0],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'client',
            to: 'steer',
            kind: 'sync',
          },
          {
            id: 'e2',
            from: 'steer',
            to: 'booking-a',
            kind: 'sync',
          },
          {
            id: 'e3',
            from: 'steer',
            to: 'booking-b',
            kind: 'sync',
          },
          {
            id: 'e4',
            from: 'steer',
            to: 'directory',
            kind: 'sync',
            label: 'which region owns this route',
          },
          {
            id: 'e5',
            from: 'booking-a',
            to: 'db-a',
            kind: 'sync',
          },
          {
            id: 'e6',
            from: 'booking-b',
            to: 'db-b',
            kind: 'sync',
          },
          {
            id: 'e7',
            from: 'db-a',
            to: 'db-b',
            kind: 'replication',
            label: 'async, Greek routes',
          },
          {
            id: 'e8',
            from: 'db-b',
            to: 'db-a',
            kind: 'replication',
            label: 'async, Italian routes',
          },
          {
            id: 'e9',
            from: 'ports',
            to: 'booking-a',
            kind: 'sync',
          },
          {
            id: 'e10',
            from: 'ports',
            to: 'booking-b',
            kind: 'sync',
          },
          {
            id: 'e11',
            from: 'booking-a',
            to: 'psp',
            kind: 'sync',
          },
          {
            id: 'e12',
            from: 'booking-b',
            to: 'psp',
            kind: 'sync',
          },
        ],
      },
      whenToPrefer:
        'Routes are far apart and latency matters, or a country requires its bookings to be stored locally, or a regional outage must affect only part of the network. Each route has one writing region, so the invariant stays a local check.',
      tradeoffs:
        "Twice the running cost, a routing directory that must itself survive failures, and bookings that span routes owned by different regions need a saga across regions. A regional failure still moves ownership of that region's routes, with the same fencing and reconciliation as active-passive.",
    },
  ],
  checks: [
    {
      id: 'booking-store',
      title: 'A service owns a transactional booking store',
      check: {
        t: 'edge',
        from: {
          kind: 'service',
        },
        to: {
          kind: ['sql-db', 'nosql-db'],
        },
      },
      severity: 'required',
      rationale: 'The capacity invariant needs conditional updates in a durable store behind a service.',
    },
    {
      id: 'client-path',
      title: 'Clients can reach a service',
      check: {
        t: 'path',
        from: {
          kind: 'client',
        },
        to: {
          kind: 'service',
        },
      },
      severity: 'required',
      rationale: 'Bookings start with a client request; a diagram without that path does not show how a sale happens.',
    },
    {
      id: 'no-client-db',
      title: 'Clients and ports do not write to a database directly',
      check: {
        t: 'no-edge',
        from: {
          kind: ['client', 'worker'],
        },
        to: {
          kind: ['sql-db', 'nosql-db', 'replica'],
        },
      },
      severity: 'anti-pattern',
      rationale: 'Capacity changes must pass through the service that enforces the invariant and the quotas.',
    },
    {
      id: 'data-replicated',
      title: 'The booking data is replicated',
      check: {
        t: 'redundant',
        sel: {
          kind: ['sql-db', 'nosql-db'],
        },
      },
      severity: 'required',
      rationale:
        'Surviving the loss of a zone or a region needs a copy of the booking data outside it. The check can only see that a copy exists; it cannot tell where it is, or tell a replicated lease store from the booking database, so the design must say.',
    },
    {
      id: 'ports-present',
      title: 'Port systems are part of the design',
      check: {
        t: 'count',
        sel: {
          kind: 'worker',
        },
        min: 1,
      },
      severity: 'recommended',
      rationale: 'Boarding must work when the cloud does not; that needs something running in the ports.',
    },
    {
      id: 'provider-behind-service',
      title: 'The payment provider is called by a backend component',
      check: {
        t: 'edge',
        from: {
          kind: ['service', 'worker'],
        },
        to: {
          kind: 'external',
        },
      },
      severity: 'recommended',
      rationale:
        'Payments in flight during a failover are one of the main reconciliation problems; the design should show where they are made.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: {
        t: 'count',
        sel: {
          kind: 'monitoring',
        },
        min: 1,
      },
      severity: 'recommended',
      rationale:
        'Replication lag is the current RPO and standby readiness decides whether failover will work; both must be measured.',
    },
  ],
  injections: [
    {
      id: 'region-lost',
      kind: 'region-failure',
      narrative:
        'On a Saturday in August at 10:40, region A stops answering: the gateways, the database and the cloud console for that region are unreachable from everywhere. Bookings are arriving at about 1.2 a second, and replication to region B was 3 seconds behind. Ports are boarding the morning sailings.',
      ask: 'Run the failover. What do you do, in which order, and what is lost? How do you find and resolve the lost bookings, and how do you protect the capacity invariant in the meantime? What happens when region A comes back?',
      reference:
        "**Decide.** Alerts from several vantage points and the provider's status page agree for about five minutes: this is a regional outage, not a blip. The on-call engineer and a second person start the runbook. Ports are unaffected: they board from their manifests.\n\n**Fence, then promote.** A is unreachable, so nothing can be done to it directly. Revoke A's write lease in the consensus store and wait until it has certainly expired: from then on, even if A recovers, its services cannot write. Remove A from DNS and record the steps that still need A (credentials, gateways, stopping its primary) for when it returns. Then promote region B's replica, grant the write lease to B's writers and set the safety margin on every sailing before B accepts writes; then switch DNS and scale B's services; agents and port servers follow the same name. About 24 minutes in total, or about 12 until most sales resume if B's reduced capacity covers the peak while it scales.\n\n**Lost:** up to the last 3 seconds of changes, about 4 bookings at this rate. Some of those customers paid. Region B does not know these bookings, so it **undercounts sold capacity** and could sell their space again.\n\n**Protect the invariant:** every sailing sells with a temporary safety margin per dimension until reconciliation clears it; only nearly full sailings notice.\n\n**Reconcile:** list the payment provider's payments since 10:35 whose booking reference B does not know; compare with the port servers' manifests, which may already hold some of those bookings. Each is reinstated if its capacity is still free, or refunded with an apology and an alternative sailing. Clear the margins sailing by sailing as reconciliation finishes.\n\n**When A returns** it cannot take bookings, because it has no lease, and its database is kept from restarting as a primary. Complete the fencing steps that needed A. Snapshot A's data and extract the changes committed after the last WAL position B had replayed when promoted (the fork point of its new timeline), check them against what reconciliation already resolved, and only then rebuild A as a replica of B (with `pg_rewind` or a fresh base backup, both of which discard A's diverged changes). Fail back in a quiet window with the same steps.",
      rubric: [
        {
          id: 'decide',
          text: 'Confirms the outage deliberately before acting and keeps ports out of the critical path',
          weight: 2,
          level: 'must',
        },
        {
          id: 'fence-first',
          text: 'Fences region A before promoting region B by a mechanism that works while A is unreachable, such as an expiring write lease',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lost-count',
          text: 'Says what is lost (the last seconds of bookings) and that some were paid',
          weight: 2,
          level: 'must',
        },
        {
          id: 'undercount',
          text: 'Recognises that B undercounts sold capacity and protects the invariant with a margin until reconciliation',
          weight: 3,
          level: 'staff',
        },
        {
          id: 'reconcile',
          text: 'Reconciles from the payment provider and the port manifests, and resolves each lost booking',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'failback',
          text: 'Keeps A fenced when it returns, extracts its unreplicated changes first, then rebuilds it as a replica',
          weight: 2,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Promote region B immediately and switch DNS, then deal with region A',
          why: 'If A is only partly down, or comes back, it may accept bookings while B does too: two writers for the same capacity.',
        },
        {
          text: 'Restart sales in B at full capacity once it is promoted',
          why: 'B lacks the last bookings, so it can sell space that is already paid for.',
        },
        {
          text: 'When region A returns, let replication merge the two databases',
          why: "PostgreSQL streaming replication does not merge diverged histories; A's unreplicated bookings would be overwritten or block the rebuild, and nothing would resolve them with the customers.",
        },
      ],
      studio: {
        initialState:
          'Region A is primary; region B is a warm standby with an asynchronous replica 3 seconds behind; 1.2 bookings a second; ports boarding from local manifests.',
        trigger: 'Region A becomes unreachable from everywhere at 10:40 on a summer Saturday.',
        symptoms:
          "- Bookings drop to zero on every channel.\n- Health checks fail from all vantage points; the region's console is unreachable.\n- Measured on B, lag climbs steadily; its last replayed commit (10:39:57) marks what it has. Ports report only that their sync link is down.",
        components: [
          'DNS traffic steering',
          'Region A services and database',
          'Region B replica and services',
          'Payment provider',
          'Port check-in servers',
          'Runbook and on-call engineers',
        ],
        reasoning:
          'All channels failing together and all vantage points agreeing point to the region, not to a service. The data at risk is the last few seconds before 10:40, and the danger after promotion is not missing data as such but selling capacity that those missing bookings already hold.',
        mitigation:
          "Let A's write lease expire, promote B, switch DNS and scale B; sell every sailing with a safety margin; reconcile lost bookings from the provider and the ports; keep A fenced until rebuilt.",
        correction:
          'Quarterly drills that run the whole runbook, payment metadata that always carries the booking reference, and reconciliation tooling ready before it is needed.',
        tradeoffs:
          'A safety margin leaves a few places unsold on busy sailings for a few hours; selling at full capacity risks giving one place to two customers.',
      },
    },
    {
      id: 'flapping-health',
      kind: 'network-partition',
      narrative:
        "A routing problem at an internet provider makes region A unreachable from one of the three monitoring locations, and so slow from another that its checks time out, for about 90 seconds; customers in most countries are unaffected. A proposal from last month would have made failover automatic: if the global health check, which fails when two of its three locations time out, fails for 60 seconds, DNS switches to region B and B's replica is promoted.",
      ask: 'What would the automatic failover have done in this event? Should failover be automatic, and if any part is, which part and with which safeguards?',
      reference:
        "With the proposal, the health check would have failed for 60 seconds and **promoted region B while region A was healthy and still taking bookings** from every client whose resolver had not yet followed the DNS change. Two primaries would then have accepted holds for the same sailings: oversold capacity, and two diverging databases to reconcile by hand. The event itself would have cost nothing.\n\nRegional failover is rare, costly to undo, and loses data, so the decision stays with people, supported by evidence:\n\n- Health is judged from **several independent vantage points** and from business signals (bookings per minute), not one check.\n- A regional failover requires the outage to persist for several minutes. The few minutes this adds are small against a 30-minute RTO.\n- What is automated is the **execution** of the runbook once decided: fencing, promotion, scaling, DNS, each step verified. That removes errors under pressure without giving a network blip the power to promote.\n- **Fencing is part of promotion**, so that even a mistaken decision cannot produce two writers.\n\nFailover **within a region** (to a synchronous standby in another zone) can be automatic, because it loses nothing committed and the high-availability manager's leader lock, held in a consensus store across three zones, fences the old primary.",
      rubric: [
        {
          id: 'split-brain',
          text: 'Shows that automatic promotion on a partial outage would create two writers',
          weight: 3,
          level: 'must',
        },
        {
          id: 'evidence',
          text: 'Bases the decision on several vantage points and business signals over minutes',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'automate-execution',
          text: 'Automates the execution of the runbook, not the decision',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'zone-auto',
          text: 'Distinguishes automatic zone failover from deliberate regional failover',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Lengthen the window so the health check must fail for five minutes instead of one',
          why: 'It reduces the risk but still lets one kind of check promote a region, and a longer partial outage would still produce two writers without fencing.',
        },
        {
          text: 'Rely on DNS to send all clients to B once switched',
          why: 'Resolvers and clients cache records beyond their lifetime; some traffic keeps reaching A for minutes.',
        },
      ],
      studio: {
        initialState: 'Region A is healthy; monitoring checks it from three locations; failover is a manual runbook.',
        trigger:
          "An internet provider's routing problem makes A unreachable from one location and slow from another for 90 seconds.",
        symptoms:
          '- One monitoring location reports A down, one reports high latency, one reports healthy.\n- Bookings per minute are normal.\n- No alerts from inside region A.',
        components: ['Monitoring locations', 'Global health check', 'DNS traffic steering', 'Region A and region B'],
        reasoning:
          'Normal bookings and disagreement between vantage points mean the region is healthy and the network path is not. An automatic promotion here would have turned a harmless event into two writers.',
        mitigation:
          'Nothing to do: the runbook requires agreement across vantage points and business signals over several minutes.',
        correction:
          'Keep the decision manual, automate and test the execution, and make fencing a mandatory step of promotion.',
        tradeoffs:
          'A manual decision adds minutes to every real failover; automation would act faster and would also act on events like this one.',
      },
    },
    {
      id: 'standby-drift',
      kind: 'partial-deployment',
      narrative:
        "During a quarterly drill the team promotes region B's replica and switches 10% of traffic to region B. Holds succeed, but every booking fails: the booking service in B cannot read the payment provider's credentials. A month earlier the provider's credentials were rotated; the new secret was set by hand in region A during an urgent fix and never added to the pipeline. The drill also shows that B runs the previous version of the booking service, which does not know a column added two weeks ago.",
      ask: 'How should the drill continue, and what does this say about the standby? Change the platform so that it cannot drift like this.',
      reference:
        "**The drill did its job:** it found two faults that would have turned a 24-minute failover into hours during a real outage. Return the traffic to A, fail back in the planned way, and record the findings.\n\n**Why the standby drifted:** both regions are not deployed from one source. A hand-set secret and a release that went only to the region taking traffic are two forms of the same gap.\n\n**Prevent it:**\n- One pipeline deploys **every release to both regions**, and fails if either fails. The standby runs the same version, scaled down.\n- Secrets come from a manager that **replicates to both regions**, and rotation is a procedure that updates both; hand-set secrets are detected by comparing what each region uses.\n- A **readiness check** runs continuously against B: version, configuration digest and secrets compared with A, plus a synthetic hold and booking against B's services in a test mode.\n- Schema changes are **expand and contract**, so that the version in B can run against the schema replicated from A at every step.\n\nDrills continue quarterly, and each one moves real traffic for long enough to exercise every operation, including payments.",
      rubric: [
        {
          id: 'drill-value',
          text: "Treats the drill's failure as its purpose and returns traffic safely",
          weight: 2,
          level: 'must',
        },
        {
          id: 'one-pipeline',
          text: 'Deploys every release and every secret to both regions from one source',
          weight: 3,
          level: 'must',
        },
        {
          id: 'readiness',
          text: 'Adds a continuous readiness check that compares the regions and exercises B',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'schema-compat',
          text: 'Keeps schema changes compatible with the version in the standby',
          weight: 2,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Fix the secret and the version in B by hand and repeat the drill',
          why: 'It fixes this drift and not the next one; the cause is that the regions are not deployed from one source.',
        },
        {
          text: 'Stop running drills during the summer season to avoid disruption',
          why: 'Summer is when a regional outage costs most; an untested standby is not a standby.',
        },
      ],
      studio: {
        initialState: 'Region B is a scaled-down standby; deployments and secrets are meant to reach both regions.',
        trigger: "A drill promotes B's replica and sends 10% of traffic to B.",
        symptoms:
          "- Holds succeed in B and every booking fails with a payment credentials error.\n- B's booking service logs an unknown column on some queries.\n- Region A shows no errors.",
        components: [
          'Deployment pipeline',
          'Secrets manager',
          'Region B booking service',
          'Replicated database schema',
          'Payment provider',
        ],
        reasoning:
          'Failures only in B, on operations that touch a recently changed secret and a recently added column, point to configuration and version drift between the regions, not to the promotion itself.',
        mitigation:
          'Return traffic to A, fail back as planned, and add the secret and the release to B through the pipeline.',
        correction:
          'One pipeline and replicated secrets for both regions, a continuous readiness check against B, and expand-and-contract schema changes.',
        tradeoffs:
          'Deploying every release to both regions makes each release slower and doubles its failure points; skipping B makes every release faster and every failover uncertain.',
      },
    },
    {
      id: 'lag-during-cancellation',
      kind: 'replication-lag',
      narrative:
        "A storm closes the port of Rafina for the afternoon. The schedule team cancels 14 sailings, and a job rebooks or refunds their 9,000 bookings in one transaction per sailing, while analysts run long reports on region B's replica. The replication lag on the dashboard, measured on B from a heartbeat row that A writes every few seconds, climbs from 3 seconds to 4 minutes and stays there for half an hour. Customers also report that holds on the replacement sailings hang for minutes. The on-call engineer asks whether a regional outage during that half hour would have lost four minutes of bookings.",
      ask: 'Would it have? Explain what the lag measured, why it grew, and why holds hung. Change the job and the monitoring.',
      reference:
        "**Which lag.** PostgreSQL's physical replication ships WAL to B continuously, including WAL of transactions that have not committed yet, and B replays it in one process. `pg_stat_replication` on A separates the stages: `flush_lag` is how long recent WAL takes to become durable on B, and `replay_lag` how long until B applies it; comparing `pg_current_wal_lsn()` with `flush_lsn` and `replay_lsn` gives the amounts in bytes. Here flush lag stayed at seconds while replay lag reached 4 minutes. These columns are read on A, so for an outage of A the B-side measure (a heartbeat row written every few seconds and read on B, an upper bound on the data at risk) is the one that remains.\n\n**So the RPO held.** WAL received by B is not lost: promotion replays it before accepting writes. What the replay backlog costs is **time**: a promotion during that half hour would have taken several minutes longer, and reads on B were 4 minutes stale.\n\n**Why replay fell behind:** the job generated a burst of WAL (rows, index entries, and full-page images after checkpoints) faster than B's single replay process applied it, and long report queries on B paused replay when they conflicted with it, up to `max_standby_streaming_delay`, which had been raised to 10 minutes so that reports would finish. (`hot_standby_feedback` is the other lever, at the cost of bloat on the primary.)\n\n**Why holds hung:** each per-sailing transaction held row locks on the capacity rows of the replacement sailings until it committed, so customer holds on those sailings waited behind it.\n\n**Changes:**\n- The job works in **small batches** (for example 100 bookings per transaction) and pauses when replay lag passes a threshold. Locks are held for a moment, and the WAL arrives at a pace B can replay.\n- **Monitor both lags:** flush lag as the current RPO, alerted above 30 seconds; replay lag as added RTO and read staleness, alerted above a few minutes.\n- Reports move to a separate replica, or B's conflict delay is set knowing that it trades report completion against replay.\n\nThe batched job must stay idempotent and resumable, so a failure halfway through rebooking does not rebook anyone twice.",
      rubric: [
        {
          id: 'cause',
          text: 'Distinguishes lag that loses data (WAL not received) from lag that delays promotion (WAL not replayed)',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lag-rpo',
          text: 'Concludes from flush lag that the RPO held and that replay lag added to the RTO',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'locks',
          text: 'Explains that long transactions held the capacity rows and blocked customer holds',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'batch-throttle',
          text: 'Batches the job, throttles it on replay lag, and keeps it idempotent and resumable',
          weight: 2,
          level: 'must',
        },
      ],
      wrongTurns: [
        {
          text: 'Add capacity to the replica in region B',
          why: 'Replay runs in one process; faster storage helps a little, and the lasting fix is to generate less WAL at once and stop queries from pausing replay.',
        },
        {
          text: "Run bulk jobs against region B's replica instead",
          why: 'A replica cannot accept writes, and the bookings belong to the primary.',
        },
      ],
      studio: {
        initialState:
          'Flush and replay lag to region B about 3 seconds; analysts run reports on B; a bulk rebooking job starts after 14 sailings are cancelled.',
        trigger: "The job writes each sailing's 600 to 700 rebookings in one transaction, one sailing after another.",
        symptoms:
          "- Replay lag on B climbs to 4 minutes; flush lag stays at seconds.\n- Holds on the replacement sailings wait for minutes.\n- B's log shows replay paused by conflicts with report queries.",
        components: [
          'Rebooking job',
          'Region A primary',
          'Region B replica and its report queries',
          'Lag monitoring',
          'Capacity rows of replacement sailings',
        ],
        reasoning:
          "Flush lag at seconds means B had the WAL, so nothing would have been lost; replay lag means it had not applied it. Holds waiting on exactly the sailings the job writes to point to the job's long transactions holding their rows.",
        mitigation:
          'Pause the job between sailings until replay catches up, then continue in small batches; pause long reports on B.',
        correction:
          'Batched, throttled, idempotent bulk jobs; separate alerts for flush and replay lag; reports on their own replica.',
        tradeoffs:
          'Small batches make the job take longer and need care to stay idempotent; one transaction per sailing is simpler and blocks customers and the standby while it runs.',
      },
    },
  ],
  followUps: [
    {
      prompt:
        'An Italian travel-agent group, now a third of sales, asks for Italian bookings to be served from a region in Italy, with personal data stored there. What changes in the design?',
      difficulty: 'expert',
      keyPoints: [
        'This is the trigger for active-active with a home region per route or per country, not load',
        'Each route has one writing region; a directory says which, and routing follows it',
        'Bookings that combine routes owned by different regions need a saga across regions or a rule that one region owns the combined booking',
        "A regional failure moves ownership of that region's routes with the same fencing and reconciliation",
        'Residency also covers backups, logs, analytics and the payment metadata, not only the primary database',
      ],
    },
    {
      prompt:
        "Before the summer season, the operations lead asks you to walk through the platform's operational readiness. Answer the questions they will ask.",
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means flush lag to region B under 30 seconds, the standby on the same version and configuration, the last drill recent, invariant checks clean, every port synced',
        'Safe to degrade: search freshness, e-mails, agent rate limits, online sales during a failover; never violated: no oversell in normal operation (after a failover, bounded by the margin and resolved before departure), boarding in ports',
        'Most important failures: a lost region, a partial network problem, a drifted standby, lag during bulk operations, a port offline for days',
        'Access: failover by two people from the rota with dedicated credentials; agents scoped to their bookings',
        'Sensitive data: personal data on port servers purged after departure once uploads are confirmed; no card data anywhere',
        'Recovery: failover runbook with an RTO of about 24 minutes, reconciliation of lost bookings within a day, failback by rebuilding the old region',
        'Rollout: every release to both regions from one pipeline; schema changes expand and contract',
        'Cost: the standby and its drills, about a third more than one region at fictional prices',
      ],
    },
    {
      prompt:
        'The board asks why you did not choose active-active, since "it is what the big companies do". What do you answer?',
      difficulty: 'intermediate',
      keyPoints: [
        'The targets (30 minutes, one minute of data) are met by a warm standby at a fraction of the cost',
        'Active-active does not make the RPO zero with asynchronous replication',
        'Capacity has one invariant per sailing, which needs one writer; active-active would have to divide ownership by route',
        'It becomes the right choice when latency or residency require it, and the design can move there',
      ],
    },
  ],
  references: [
    {
      title: 'AWS whitepaper: Disaster recovery options in the cloud',
      url: 'https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL documentation: High Availability, Load Balancing, and Replication',
      url: 'https://www.postgresql.org/docs/current/high-availability.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL documentation: Failover',
      url: 'https://www.postgresql.org/docs/current/warm-standby-failover.html',
      kind: 'official',
    },
    {
      title: 'Google SRE Book, Chapter 26: Data Integrity',
      url: 'https://sre.google/sre-book/data-integrity/',
      kind: 'book',
    },
    {
      title: 'Martin Kleppmann, Designing Data-Intensive Applications',
      kind: 'book',
      locator: 'Chapter 5, Replication: leaders and followers, handling node outages',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references', 'rubric'],
    fingerprint: 'a44d330747e22bf4',
    limitations:
      'Part 7A, three review rounds. An independent model recomputed every capacity step, checked each variant against the checks, and checked claims against PostgreSQL failover and high-availability docs, the AWS DR whitepaper and the SRE book (fetched); WAL replay, rewind and lease timing from knowledge. Prices fictional. Cross-design pass fixes verified. No human review.',
  },
  studio: {
    statements: [
      {
        id: 'sell-and-board',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Sell, change and cancel tickets for passengers, vehicles and cabins online, through agents and in ports, and check in and board in ports.',
      },
      {
        id: 'no-oversell',
        kind: 'requirement',
        category: 'consistency',
        text: "Sold plus held never exceeds a sailing's capacity in normal operation; after a failover any double sale is found and resolved before departure.",
      },
      {
        id: 'boarding-offline',
        kind: 'requirement',
        category: 'availability',
        text: 'Every port can check in and board the next 48 hours of sailings with no connection to either region.',
      },
      {
        id: 'regional-targets',
        kind: 'requirement',
        category: 'recovery',
        text: 'After a regional outage, sales resume within 30 minutes and at most one minute of bookings is lost; every lost booking is found and resolved within a day.',
      },
      {
        id: 'booking-latency',
        kind: 'requirement',
        category: 'latency',
        text: 'Search under about 800 ms and hold or book under 2 seconds at p99, excluding the payment provider.',
      },
      {
        id: 'out-of-scope',
        kind: 'exclusion',
        category: 'behaviour',
        text: 'Fare management, loyalty, freight for lorries, crew and vessel operations, and the accounting ledger are out of scope.',
      },
      {
        id: 'volume',
        kind: 'assumption',
        category: 'traffic',
        text: 'About 36,000 bookings on a peak summer day, 12% of them in the busiest hour, 40 searches per booking.',
      },
      {
        id: 'provider-metadata',
        kind: 'assumption',
        category: 'behaviour',
        text: 'The payment provider accepts an idempotency key and stores a booking reference with each payment, and can list payments by time.',
      },
      {
        id: 'margin-acceptable',
        kind: 'assumption',
        category: 'other',
        text: 'Unresolved: commercial has not said whether holding back a few places per near sailing after a failover is acceptable. The design assumes it is; refusing it means accepting a risk of oversell until reconciliation.',
      },
      {
        id: 'residency',
        kind: 'assumption',
        category: 'compliance',
        text: "Unresolved: whether Italian agents' bookings must be stored in Italy. Today nothing requires it; if it becomes required, the topology changes to a home region per route.",
      },
      {
        id: 'one-team',
        kind: 'constraint',
        category: 'other',
        text: 'One platform team of eight engineers runs the system, including the new lease store; there is no dedicated site reliability team.',
      },
    ],
    invariants: [
      'Sold plus held never exceeds capacity in any dimension: enforced by a conditional update per dimension in one transaction, and by a check constraint.',
      "Exactly one region accepts writes for the booking data at any moment: enforced by a write lease from a consensus store outside region A's failure domain, which promotion waits to expire, with routing, credentials and the old primary fenced as soon as they can be reached; B's writers acquire the lease before their first write, so failback can revoke it the same way.",
      "Offline sales in a port never compete with central sales: enforced by a quota subtracted from the sailing's capacity before it is given to the port, and after a failover by reconciliation that compares each port's quota record with B's and re-subtracts any lost allocation.",
      'After a failover, every sailing sells with a safety margin until reconciliation clears it: enforced by a per-dimension margin column that the hold statement includes in its capacity check.',
      "Every payment can be matched to a booking or refunded, and a retry is never charged twice: enforced by a provider idempotency key derived from the client's key, the booking reference in the payment's metadata, and reconciliation after every failover.",
      'The standby runs the same version, configuration and secrets as the primary: enforced by one pipeline for both regions and a continuous readiness comparison.',
    ],
    workflows: [
      {
        title: 'Holding and booking a car with four passengers',
        steps: [
          'The client sends a hold with an idempotency key for one vehicle of 4.5 metres and four passengers.',
          'The booking service updates lane metres and seats in one transaction, each conditionally on free capacity, and stores the hold with its expiry.',
          "The client pays; the service authorises with a key derived from the client's idempotency key and the booking reference in the metadata.",
          'In one transaction the hold, if still active, moves held to sold and becomes a booking with tickets, and an outbox event sends the e-mail and updates the port manifest; the payment is then captured, or voided if the hold had expired and capacity is gone.',
          'An expiry job holding the write lease releases expired holds by decrementing `held`.',
        ],
      },
      {
        title: 'Regional failover',
        steps: [
          'Confirm the outage from several vantage points and business signals over about five minutes; two people start the runbook.',
          "Revoke region A's write lease and wait until it has expired; remove A from DNS and fence what can be reached.",
          "Promote region B's replica, grant the write lease to B's writers and set the safety margin on every sailing before B accepts writes.",
          "Switch DNS, and scale B's services while it already serves.",
          'Reconcile lost bookings from the provider and the port manifests, then clear the margins.',
        ],
      },
      {
        title: 'Failback after region A returns',
        steps: [
          'Keep region A without a write lease and its database from starting as a primary; complete the fencing steps that needed A.',
          "Snapshot A's data and extract the changes it committed after the last WAL position B had replayed when promoted (the fork point of its new timeline); check them against reconciliation.",
          'Rebuild A as a replica of B with pg_rewind or a fresh base backup.',
          'Run a readiness check against A, then move back in a quiet window with the same fencing steps.',
        ],
      },
      {
        title: 'Boarding in a port with no connection',
        steps: [
          'The port server holds manifests for the next 48 hours and a sales quota per sailing.',
          'Agents sell from the quota and scan tickets at the gate against the local manifest; a validly signed ticket missing from it boards and is flagged.',
          'Boarding events and quota sales are stored locally with their own ids.',
          'When the link returns, they are uploaded; duplicates are ignored and a ticket scanned in two ports is flagged.',
        ],
      },
    ],
    decisions: [
      {
        id: 'topology',
        topic: 'Which topology survives a regional outage',
        considerations:
          'The forces are a 30-minute RTO and a one-minute RPO, a capacity invariant per sailing, a modest load, a small team, and a budget.\n\nA sound record weighs backups restorable in another region (cheapest, hours to recover), active-passive with a warm standby (minutes, a few seconds of loss, a standby to keep real) and active-active with a home region per route (best locality and partial outages, twice the cost, ownership and cross-region bookings to manage).\n\n**Reversibility:** moving from active-passive to active-active later is a large but incremental change if routes already carry an owner. **Validate** with a drill that measures the real RTO and counts lost bookings. **Reconsider** if latency, residency or the targets change.',
        rubric: [
          {
            id: 'from-targets',
            text: 'Derives the topology from the targets and the cost of an outage',
            weight: 3,
            level: 'must',
          },
          {
            id: 'invariant-owner',
            text: 'Keeps one writer for the capacity invariant in whichever topology',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'cheapest',
            text: 'Chooses the cheapest option that meets the targets, or justifies more',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'failover-decision',
        topic: 'Who or what decides a regional failover',
        considerations:
          'The forces are the RTO, the risk of two writers if a partial outage is mistaken for a total one, and engineers woken at night.\n\nA sound record weighs an automatic failover on a single health check (fastest, acts on partial outages too), an automatic failover that needs a quorum of independent vantage points and business signals and is always fenced by an expiring write lease (fast and defensible, more to build and test), a human decision with an automated runbook (minutes slower, fewer mistakes) and a fully manual procedure (slowest and error-prone under pressure).\n\n**Reversibility:** easy to change, since it is procedure and tooling. **Validate** by replaying past monitoring data, including partial network events, against the proposed rule. **Reconsider** if outages become frequent enough that minutes matter more than the risk of a false failover.',
        rubric: [
          {
            id: 'false-positive',
            text: 'Weighs the cost of a failover on a partial outage',
            weight: 3,
            level: 'must',
          },
          {
            id: 'fencing-always',
            text: 'Makes fencing part of promotion whoever decides',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'automate-steps',
            text: 'Automates the steps even if the decision is human',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'offline-ports',
        topic: 'How much ports can do without the cloud',
        considerations:
          'The forces are boarding that must never stop, ticket offices that also sell, personal data held in ports, and the capacity invariant.\n\nA sound record weighs boarding only from a local manifest (simple, no offline sales), boarding plus sales from a quota (more useful, quota management needed), and a full local replica that can sell any capacity (most useful, breaks the invariant without consensus).\n\n**Reversibility:** quotas can be introduced or removed without changing the central design. **Validate** by disconnecting a port for a day in the low season. **Reconsider** quota sizes when offline sales are often refused while capacity is free.',
        rubric: [
          {
            id: 'boarding-local',
            text: 'Makes boarding independent of the cloud',
            weight: 3,
            level: 'must',
          },
          {
            id: 'bounded-sales',
            text: 'Bounds offline sales so they never compete with central sales',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'data-held',
            text: 'Accounts for the personal data held in ports',
            weight: 1,
            level: 'senior',
          },
        ],
      },
      {
        id: 'lost-bookings',
        topic: 'What to do with bookings lost in a failover',
        considerations:
          'The forces are customers who may have paid, capacity that may since have been sold, and a small team.\n\nA sound record weighs synchronous replication across regions (no loss, about 75 ms on every booking and a dependency on the second region), accepting the loss with reconciliation from the provider and the ports and a temporary safety margin, and accepting the loss with reconciliation only (risk of oversell on busy sailings until it finishes).\n\n**Reversibility:** switching to synchronous replication later is a configuration change with a latency cost. **Validate** in a drill by counting lost bookings and how long reconciliation takes. **Reconsider** if lost bookings become frequent or valuable enough to justify the latency.',
        rubric: [
          {
            id: 'find-them',
            text: 'Has a way to find every lost booking, including paid ones',
            weight: 3,
            level: 'must',
          },
          {
            id: 'protect-capacity',
            text: 'Protects capacity until reconciliation finishes',
            weight: 2,
            level: 'staff',
          },
          {
            id: 'sync-weighed',
            text: 'Weighs synchronous replication by its cost and dependency',
            weight: 2,
            level: 'senior',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-targets-first',
        text: 'The design starts from recovery targets and the cost of an outage, and picks the simplest topology that meets them',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-one-writer',
        text: 'At every moment, including during failover and failback, one region writes the booking data',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-honest-rpo',
        text: 'The design states what asynchronous replication loses, how lost bookings are found, and how capacity is protected meanwhile',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-boarding',
        text: 'Boarding in ports never depends on the cloud',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-real-standby',
        text: 'The standby is kept real by one pipeline, readiness checks and drills that move real traffic',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-when-more',
        text: 'The design says when active-active would become the right answer and how it would divide ownership',
        weight: 2,
        level: 'staff',
      },
    ],
  },
})
