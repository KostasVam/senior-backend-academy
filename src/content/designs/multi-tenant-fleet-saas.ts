import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-multi-tenant-fleet-saas',
  title: 'Multi-tenant fleet management SaaS',
  summary:
    'Serve 1,400 haulage companies of very different sizes from one platform: tenant isolation in every path, fair sharing of capacity, per-tenant restore and deletion, and moving a tenant to its own database.',
  difficulty: 'expert',
  tags: ['multi-tenant', 'tenant-isolation', 'row-level-security', 'noisy-neighbour', 'saas', 'logistics'],
  relatedModules: ['system-design', 'security', 'databases', 'architecture-ddd'],
  estimatedMinutes: 90,
  sections: {
    problem: {
      brief:
        "Tachyline, a fictional company, sells a fleet management service to 1,400 haulage companies: live vehicle positions, trips, drivers' working hours, maintenance and reports for their own customers. Tenants range from a family firm with 3 lorries to a national carrier with 6,000. Each vehicle's tracker sends its position every 30 seconds.\n\nThe product grew as one application and one database with a `company_id` column. Two things now force a redesign: a large carrier wants its data isolated by contract, and last month a support engineer found that a report export briefly contained another company's trips.\n\nDesign the platform so that every tenant's data stays its own in every path, large and small tenants can share it fairly, and tenants can be restored, deleted and moved one at a time.",
      prompts: [],
      reference:
        'The load is moderate and well understood. The hard part is that **tenant isolation is a property of every path**, not of the database alone: API requests, background jobs, telemetry ingestion, caches, search, files, exports and logs all carry data, and one path without the tenant is enough for a leak. The second difficulty is that tenants differ by three orders of magnitude, so one isolation model rarely fits all of them. The decisions that matter are where the tenant comes from, how it is enforced structurally rather than by remembering a filter, which tenants share what, how load is contained per tenant, and how one tenant is restored, deleted or moved without touching the others.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm before designing, and say what you leave out.',
      prompts: [
        'Which operations act on one tenant as a whole, rather than on a request?',
        "Who besides the tenant's own users sees its data?",
      ],
      reference:
        "- **Ingest** positions from trackers, mapped to a vehicle and a tenant by the platform's device registry.\n- **Live map** of a tenant's vehicles; **trips** and **drivers' hours** derived from positions; **maintenance** records.\n- **Reports and exports** per tenant, including scheduled monthly reports, and a **portal** where a tenant's own customers see their shipments.\n- **Users and roles** per tenant, with single sign-on for large tenants.\n- **Tenant operations:** onboard, suspend, export everything, restore after a mistake, delete on departure, move to another isolation tier.\n- **Support access** by Tachyline staff, scoped, time-limited and visible to the tenant.\n\nOut of scope unless asked: routing and dispatch optimisation, billing and invoicing to tenants, tracker firmware.",
      rubric: [
        {
          id: 'tenant-ops',
          text: 'Lists operations on a tenant as a whole (restore, delete, export, move)',
          weight: 2,
          level: 'must',
        },
        {
          id: 'all-viewers',
          text: 'Includes everyone who sees tenant data: users, their customers, support staff',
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
      brief: 'State the non-functional requirements with numbers where you can, and rank them.',
      prompts: [
        'Which requirement is absolute?',
        'What does "fair" mean between a tenant of 3 vehicles and one of 6,000?',
      ],
      reference:
        "- **No cross-tenant access, ever,** in any path: request, job, cache, search, file, export, log or support tool. Ranked first; any breach is a reportable incident.\n- **Fairness:** no tenant's load may push another tenant's live map above 2 seconds or its reports past their deadline. Limits are per tenant and per plan.\n- **Freshness:** a position appears on the live map within 10 seconds of being sent.\n- **Availability:** 99.9% a month for the live map and the API.\n- **Per-tenant recovery:** one tenant's data can be restored to a point in the last 14 days without affecting others; a departing tenant's data is deleted everywhere within 30 days, and from backups when they expire.\n- **Contractual isolation:** tenants on the dedicated tier get their own database and backups, encrypted with their own key. Shared components (Redis, object storage, search and logs) hold their data only under tenant-scoped keys; Kafka carries positions keyed by vehicle, and the tenant is attached from the device registry before anything is stored. Shared components can be dedicated on request at extra cost.\n- **Cost:** infrastructure cost per vehicle is measured, so each plan stays profitable.",
      rubric: [
        {
          id: 'isolation-first',
          text: 'Ranks cross-tenant isolation first and covers every path, not only queries',
          weight: 3,
          level: 'must',
        },
        {
          id: 'fairness',
          text: 'States fairness as per-tenant limits with a measurable effect on others',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'per-tenant-recovery',
          text: 'Requires per-tenant restore and deletion with time bounds',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'cost-per-tenant',
          text: 'Requires cost to be measurable per tenant or per vehicle',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    workload: {
      brief:
        'Assume 120,000 vehicles across 1,400 tenants, one position every 30 seconds per vehicle, a daytime peak of 1.5 times the average, 100 bytes per stored position and 90 days of raw positions. The largest tenant has 6,000 vehicles; the median has 25. Monthly reports run on the first working day of the month.',
      prompts: [
        'Where does the load come from, and how is it distributed across tenants?',
        'What does the largest tenant do to shared resources?',
      ],
      reference:
        'Ingestion is steady and moderate: about 4,000 positions a second on average and 6,000 at the daytime peak, a few terabytes of raw positions in total. It is spread across many tenants. The skew is in **reads**: a monthly report for the largest tenant scans about half a billion positions, and all tenants run reports on the same morning. The workload is therefore shaped by a few large tenants and by synchronised schedules, not by the average.',
      rubric: [
        {
          id: 'ingest',
          text: 'Estimates ingestion as steady and moderate',
          weight: 1,
          level: 'must',
        },
        {
          id: 'skew',
          text: 'Identifies the skew between tenants and the synchronised report schedule as the risk',
          weight: 3,
          level: 'senior',
        },
      ],
    },
    capacity: {
      brief: "Estimate ingestion, storage and the work of the largest tenant's report. Work through the steps below.",
      prompts: ['Which number would change the isolation model for the largest tenant?'],
      reference:
        "Average ingestion is 4,000 positions a second and peaks at 6,000; raw positions take about 35 GB a day and about 3.1 TB for 90 days. None of this needs more than one well-run database cluster for telemetry. The largest tenant is 5% of vehicles but its monthly report scans about 518 million rows, which on shared hardware competes directly with everyone else's reports on the same morning. That, together with its contractual demand, is what justifies a dedicated database for it: the reason is isolation of load and of data, not total volume.",
      rubric: [
        {
          id: 'volume',
          text: 'Derived ingestion and storage from vehicles, interval and retention',
          weight: 2,
          level: 'must',
        },
        {
          id: 'largest',
          text: "Quantified the largest tenant's report and connected it to the isolation decision",
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief:
        'Define how a request is tied to a tenant, the main API, and the contract for background jobs and telemetry.',
      prompts: [
        'Where does the tenant come from in a request, a job and a position report?',
        "What does a support engineer's request look like?",
      ],
      reference:
        "**Tenant resolution.** A request's tenant comes from the authenticated token's organisation claim, never from a path, header or body parameter. The subdomain (`acme.tachyline.example`) only selects the login page. A path that names another tenant's resource returns 404, not 403, so it does not confirm that the resource exists.\n\n```\nGET  /vehicles?cursor=...\nGET  /vehicles/{vehicleId}/positions?from=...&to=...\nPOST /reports            { type, period }  -> 202 { reportId }\nGET  /reports/{reportId}\nPOST /exports            -> 202 { exportId }   (whole-tenant export)\n```\n\n**Jobs** carry `tenantId` as a required field; a worker refuses a job without one and sets the tenant context from it before touching data.\n\n**Telemetry:** a tracker authenticates with its own credential; the ingestion service looks up the device in the registry to find its vehicle and tenant. A tenant id sent by the device is ignored.\n\n**Portal:** a tenant's customers sign in as portal users whose tokens carry the tenant and the customer; portal queries are scoped to that customer's shipments in addition to the tenant.\n\n**Support access:** an engineer requests access to one tenant for a reason and a time window; the token issued carries that tenant and an expiry, and the tenant sees the access in its audit log.",
      rubric: [
        {
          id: 'from-token',
          text: 'Takes the tenant from the authenticated principal, never from client input',
          weight: 3,
          level: 'must',
        },
        {
          id: 'jobs-telemetry',
          text: 'Carries the tenant explicitly in jobs and derives it from the registry for devices',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'support',
          text: 'Gives support access its own scoped, time-limited, visible grant',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'not-found',
          text: "Avoids confirming the existence of other tenants' resources",
          weight: 1,
          level: 'senior',
        },
      ],
    },
    dataModel: {
      brief: 'Define the tables, how tenant isolation is enforced in the database, and the tenant directory.',
      prompts: ['What enforces isolation if a query forgets the filter?', 'How are positions stored and partitioned?'],
      reference:
        "**Tenant directory** (a small, replicated table or service): `tenants(id, plan, tier, database, status, key_id)`. Every component resolves a tenant's location from it.\n\n**Shared tier (most tenants):** one PostgreSQL cluster. Every table has `tenant_id`; primary and unique keys include it (`UNIQUE (tenant_id, registration_plate)`), so uniqueness is per tenant and a foreign key cannot point across tenants.\n\n- **Row-level security** on every table: `USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)` and the same expression in `WITH CHECK` for writes. Without `missing_ok` an unset setting raises an error, and after an earlier `SET LOCAL` the setting reads as an empty string on a reused connection, which fails the cast; `nullif` turns both into NULL, which matches no rows. The application connects as a role that does not own the tables and has no `BYPASSRLS`, and `FORCE ROW LEVEL SECURITY` is set so the policy applies even to the owner. The tenant is set per transaction with `SET LOCAL`, so a pooled connection cannot carry it into the next request.\n- **Positions:** `positions(tenant_id, vehicle_id, recorded_at, lat, lon, speed, ...)` partitioned by day, with `PRIMARY KEY (tenant_id, vehicle_id, recorded_at)`, so a repeated position is rejected and copying positions again is idempotent. Dropping a day's partition enforces the 90-day retention cheaply.\n\n**Dedicated tier:** the same schema in a database of the tenant's own; the directory points to it. Same code, different location.\n\n**Outside the database:** cache keys, object storage paths, search documents and log fields all start with or include the tenant id, built by shared helpers that require a tenant context.",
      rubric: [
        {
          id: 'composite-keys',
          text: 'Includes the tenant in keys and uniqueness',
          weight: 2,
          level: 'must',
        },
        {
          id: 'rls-details',
          text: 'Uses row-level security correctly: non-owner role without BYPASSRLS, FORCE, SET LOCAL, WITH CHECK',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'directory',
          text: "Resolves each tenant's location from a directory so tiers share the same code",
          weight: 2,
          level: 'senior',
        },
        {
          id: 'beyond-db',
          text: 'Extends tenant scoping to caches, files, search and logs',
          weight: 2,
          level: 'must',
        },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: how requests, jobs and telemetry reach the data, where the tenant is enforced, and how the dedicated tier fits.',
      prompts: [
        'Where is the tenant context established in each path?',
        'How does a request for a dedicated tenant reach its database?',
      ],
      reference:
        "**A shared (pooled) tier with a dedicated (silo) tier for tenants who need it, behind one tenant directory.**\n\n- **API gateway** authenticates, applies per-tenant rate limits and passes the verified tenant to the services.\n- **Application services** resolve the tenant's database from the directory (cached briefly), open a transaction, set the tenant context, and use repositories that require it.\n- **Telemetry ingestion:** trackers send to an ingestion gateway; positions go to **Kafka**, keyed by vehicle; ingestion workers look up the tenant in the device registry and write in batches to the tenant's telemetry database. A per-tenant quota on ingestion protects against a misconfigured fleet sending far too often.\n- **Jobs and reports** run on worker pools: a shared pool with **per-tenant concurrency limits** for small reports, and a separate pool for large reports and exports, so one tenant's month-end cannot starve the rest. Every job's queries run under a per-plan statement timeout. Large reports read from a report replica, kept separate from the standby so that long scans neither delay failover nor bloat the primary.\n- **Dedicated tier:** the largest tenants get their own database (and, on request, their own worker pool). The directory points to it.\n- **Caches, object storage, search** are shared, with tenant-scoped keys and paths built by shared helpers.\n- **Metering** records usage per tenant (positions, report time, storage) for fairness, capacity and cost.",
      rubric: [
        {
          id: 'every-path',
          text: 'Establishes the tenant context in requests, jobs and ingestion, each from a trusted source',
          weight: 3,
          level: 'must',
        },
        {
          id: 'tiers',
          text: 'Combines a shared tier with a dedicated tier behind one directory and one code path',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'contain-load',
          text: 'Contains heavy tenants with per-tenant limits and separate pools for large work',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'metering',
          text: 'Measures usage per tenant',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    technology: {
      brief: 'Choose the technologies and justify each against an alternative.',
      prompts: ['Why not a separate database for every tenant?', 'Where do positions live?'],
      reference:
        "- **PostgreSQL** for tenant data, with row-level security as a second layer behind scoped repositories. Database per tenant for 1,400 tenants would multiply migrations, connections and cost; schema per tenant shares a cluster but still multiplies migrations and catalog size. Both are kept for the few tenants who need them.\n- **PostgreSQL partitioned by day** for positions at this volume; a time-series extension or a columnar store becomes attractive if reports grow. A separate time-series database would need its own tenant enforcement, which is the risk this design is trying to reduce.\n- **Kafka** for telemetry: absorbs bursts after a mobile network outage, when thousands of trackers send their buffered positions at once.\n- **Redis** for the live map's last known positions, keyed by tenant and vehicle.\n- **Logical replication with row filters** (PostgreSQL 15 and later) to copy one tenant's rows when moving it between tiers. The publication filters on `tenant_id`, which is part of each table's replica identity (its primary key), publishes `insert, update, delete` but not `truncate` (row filters do not apply to TRUNCATE), and uses `publish_via_partition_root`. The replication roles have `BYPASSRLS`, are used only for moves and are audited; daily partitions are created on the target in advance, because DDL is not replicated. On the dedicated database, FORCE ROW LEVEL SECURITY is enabled only after the switch, because the subscriber's apply process writes as the table owner.\n- **An identity provider** with one organisation per tenant, and single sign-on federation for large tenants.",
      rubric: [
        {
          id: 'rls-as-layer',
          text: 'Uses RLS as a second layer, not the only control',
          weight: 2,
          level: 'must',
        },
        {
          id: 'silo-cost',
          text: 'Weighs database or schema per tenant by migrations, connections and cost',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'move-tooling',
          text: 'Has a concrete mechanism to move one tenant',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    scaling: {
      brief: 'Explain how the platform scales with more tenants, more vehicles and a few much larger tenants.',
      prompts: [
        'What breaks first when a tenant with 20,000 vehicles signs?',
        'How do you add capacity without moving everyone?',
      ],
      reference:
        "Ingestion scales with Kafka partitions and workers; telemetry writes are batched. The shared database is the first limit, and it is reached by **one large tenant's reads** before it is reached by the total.\n\nWhen the shared tier fills, add a **second shared cluster** and place new tenants there through the directory; existing tenants stay. A new very large tenant starts on the dedicated tier. Moving a tenant is a routine operation (copy, verify, switch the directory), so rebalancing is possible without a platform-wide migration.\n\nReport load is shaped by **schedules**: month-end reports are spread over the morning by queueing them with a per-tenant concurrency limit, and the largest are run on a replica or the tenant's own database.",
      rubric: [
        {
          id: 'first-limit',
          text: "Identifies large tenants' reads as the first limit",
          weight: 2,
          level: 'must',
        },
        {
          id: 'add-cells',
          text: 'Adds shared clusters through the directory instead of resharding everyone',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'schedules',
          text: 'Spreads synchronised schedules',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    consistency: {
      brief:
        "State the consistency model for live positions, trips and reports, and what happens to a tenant's data while it is being moved.",
      prompts: [
        'How fresh is the live map, and how fresh must a report be?',
        "During a move, where are the tenant's writes?",
      ],
      reference:
        "- **Live map:** last known position per vehicle from Redis, updated by ingestion within seconds; it may skip positions and that is acceptable.\n- **Trips and drivers' hours** are derived by workers from positions and can be recomputed; late positions (a tracker reconnecting after an hour) trigger recomputation of the affected trip.\n- **Reports** run on a snapshot (a replica or a repeatable-read transaction) so a report is internally consistent.\n- **During a tenant move** the tenant has exactly one writable location at all times: the old one until the switch, the new one after. The switch is a short write freeze for that tenant only: stop its writes, wait for replication to catch up, verify counts, flip the directory, and make every component reload the directory before it accepts the tenant's writes again.",
      rubric: [
        {
          id: 'derived',
          text: 'Treats trips and hours as recomputable from positions, handling late data',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'snapshot-reports',
          text: 'Runs reports on a consistent snapshot',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'one-location',
          text: 'Keeps one writable location per tenant during a move, with a per-tenant freeze and directory reload',
          weight: 3,
          level: 'must',
        },
      ],
    },
    failure: {
      brief: 'Walk through failure modes, including the ones that turn into isolation failures.',
      prompts: ['What happens if the tenant context is missing in a job?', 'What happens if the directory is stale?'],
      reference:
        "- **Missing tenant context** in a job or request: the repository refuses to run; if a query slips past it, row-level security matches no rows, because an unset or reset setting becomes NULL. Failing closed turns a would-be leak into an error or an empty result.\n- **Stale directory** after a tenant move: a component writes to the old location. Components reload the directory on a version change, and the old location refuses the moved tenant's writes (its status there is `moved`).\n- **Shared database primary fails:** a synchronous standby is promoted; all shared-tier tenants see a short write outage; dedicated tenants are unaffected.\n- **One tenant's burst** (thousands of trackers reconnecting): Kafka absorbs it. Partitions are keyed by vehicle and shared between tenants, so slowing one tenant's messages would stall everyone on the same partitions; instead, positions over the tenant's quota are diverted to an overflow topic (and meanwhile only the latest position per vehicle updates the live map), and the shared partitions keep moving.\n- **Cache or search failure:** the live map falls back to the database with a lower refresh rate.\n- **A bad migration** applied to every shared tenant at once: migrations are expand-and-contract, and the dedicated tenants' databases are migrated after the shared tier has run the new version for a while.",
      rubric: [
        {
          id: 'fail-closed',
          text: 'Makes a missing tenant context fail closed',
          weight: 3,
          level: 'must',
        },
        {
          id: 'stale-directory',
          text: 'Handles a stale directory after a move',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'blast-radius',
          text: 'Compares the blast radius of failures in the shared and dedicated tiers',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    security: {
      brief: 'Consider how tenant data can leak or be abused, by attackers, by tenants and by your own staff.',
      prompts: ['Which roles can see more than one tenant?', 'What happens when a leak is found?'],
      reference:
        "- **Structural controls:** tenant from the token; repositories and key builders that require a tenant context; row-level security with a non-owner role; tests in every path that create two tenants and assert that one cannot see the other's data.\n- **Cross-tenant roles** (support, operations, analytics) are separate identities with scoped, time-limited grants, recorded in the tenant's audit log. Cross-tenant analytics on positions runs only if the tenants' contracts instruct it (unresolved, see the assumptions); pseudonymised data remains personal data.\n- **Personal data:** vehicle positions are linked to drivers, so they are personal data. Tachyline processes them on behalf of its tenants, who are the controllers; a breach is reported to the affected tenants without undue delay, and each tenant decides on notifying its authority (under the GDPR within 72 hours where feasible, unless the breach is unlikely to result in a risk) and its drivers.\n- **Dedicated tenants' keys:** their databases and backups are encrypted with keys of their own, which makes deletion and contractual isolation verifiable.\n- **Abuse:** per-tenant rate limits and ingestion quotas; device credentials can be revoked per tracker.\n- **Departure:** a leaving tenant's data is deleted from every copy: tables, position partitions, files, search, caches, Kafka topics within their retention, replicas, logs and any analytics copies. Backups cannot be edited: shared-tier copies remain until they expire, within the stated retention; a dedicated tenant's key is destroyed at departure, which makes its backups unreadable at once.",
      rubric: [
        {
          id: 'two-tenant-tests',
          text: 'Tests isolation with two tenants in every path',
          weight: 2,
          level: 'must',
        },
        {
          id: 'staff-access',
          text: 'Scopes and records cross-tenant staff access',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'processor',
          text: 'Identifies positions as personal data and the platform as processor in a breach',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'tenant-deletion',
          text: 'Plans deletion of a departing tenant across every copy (tables, partitions, files, search, caches, Kafka, replicas, logs, analytics, backups) and states what remains until when',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on, per tenant and for the platform.',
      prompts: ['How do you see a noisy neighbour before customers do?', 'How would you detect a cross-tenant leak?'],
      reference:
        "- **Per tenant:** request rate, query time, report time, ingestion rate and storage, with the top tenants by each on a dashboard.\n- **Fairness:** live-map latency and report deadlines by tenant, alerted when a tenant's experience degrades while another tenant's usage spikes.\n- **Isolation signals:** requests refused for a missing tenant context, 404s on resources that exist in another tenant, and a canary pair of synthetic tenants whose data is checked continuously for leakage.\n- **Moves and restores:** replication lag of a move in progress, verification results, and directory versions per component.\n- **Cost per vehicle** per plan, monthly.",
      rubric: [
        {
          id: 'per-tenant-metrics',
          text: 'Measures usage and experience per tenant',
          weight: 2,
          level: 'must',
        },
        {
          id: 'leak-detection',
          text: 'Has signals that could reveal a leak, such as canary tenants',
          weight: 2,
          level: 'staff',
        },
        {
          id: 'cost',
          text: 'Tracks cost per vehicle or per tenant',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    cost: {
      brief: 'Discuss the cost of each isolation model and how it is allocated. All prices are fictional.',
      prompts: ['What does a tenant cost on each tier?', 'When does the dedicated tier pay for itself?'],
      reference:
        'With fictional prices, the shared tier costs about **€14,000 a month** for about 1,390 tenants and 100,000 vehicles: about **€10 per tenant**, or 14 cents per vehicle. The ten dedicated tenants have the other 20,000 vehicles; each dedicated database with a standby costs about **€900 a month** before staff time, so it is offered only on a plan whose price covers it, or required for tenants whose load would otherwise disturb others.\n\nSixteen dedicated databases at €900 already cost more than the whole shared tier; packing many tenant databases into one cluster lowers this, but keeps migrations, connections and on-call work multiplied. Metering per tenant is what turns these figures from guesses into a pricing decision.',
      rubric: [
        {
          id: 'per-tier',
          text: 'Compares cost per tenant on each tier',
          weight: 2,
          level: 'must',
        },
        {
          id: 'pricing',
          text: 'Ties the dedicated tier to plan pricing or to load',
          weight: 2,
          level: 'senior',
        },
      ],
    },
  },
  capacity: {
    givens: [
      {
        label: 'Vehicles across all tenants',
        value: '120,000',
      },
      {
        label: 'Seconds between position reports from one vehicle',
        value: '30',
      },
      {
        label: 'Daytime peak factor',
        value: '1.5',
      },
      {
        label: 'Stored size of one position report',
        value: '100 bytes',
      },
      {
        label: 'Raw position retention',
        value: '90 days',
      },
      {
        label: 'Vehicles of the largest tenant',
        value: '6,000',
      },
      {
        label: 'Days covered by a monthly report',
        value: '30',
      },
      {
        label: 'Tenants',
        value: '1,400',
      },
    ],
    steps: [
      {
        id: 'avg-ingest',
        prompt: 'How many positions per second arrive on average?',
        unit: 'positions/second',
        expected: 4000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '120,000 vehicles ÷ 30 seconds = **4,000 positions/second**.',
      },
      {
        id: 'peak-ingest',
        prompt: 'How many at the daytime peak?',
        unit: 'positions/second',
        expected: 6000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '4,000 × 1.5 = **6,000 positions/second**.',
      },
      {
        id: 'daily-storage',
        prompt: 'How much raw position data is stored per day, before indexes?',
        unit: 'GB',
        expected: 34.56,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '4,000 × 86,400 = 345,600,000 positions × 100 bytes = **34.56 GB/day**.',
      },
      {
        id: 'retained',
        prompt: 'How much raw position data is held for the retention period, before indexes and replicas?',
        unit: 'TB',
        expected: 3.11,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '34.56 GB × 90 = 3,110 GB ≈ **3.1 TB**.',
      },
      {
        id: 'largest-report',
        prompt: "How many positions does the largest tenant's monthly report scan, in millions?",
        unit: 'million positions',
        expected: 518.4,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          'One vehicle sends 86,400 ÷ 30 = 2,880 positions a day. 6,000 × 2,880 × 30 = 518,400,000 = **518.4 million**.',
      },
      {
        id: 'largest-share',
        prompt: 'What percentage of all vehicles does the largest tenant have?',
        unit: '%',
        expected: 5,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '6,000 ÷ 120,000 = **5%**. A small share of the total, and still the largest single load on report day.',
      },
    ],
  },
  variants: [
    {
      id: 'pooled-with-silos',
      title: 'Shared tier with row-level security, and dedicated databases for a few tenants',
      graph: {
        nodes: [
          {
            id: 'users',
            kind: 'client',
            label: 'Tenant users and their customers',
            pos: [0, 100],
          },
          {
            id: 'trackers',
            kind: 'client',
            label: 'Vehicle trackers',
            pos: [0, 300],
          },
          {
            id: 'gw',
            kind: 'api-gateway',
            label: 'API gateway (auth, per-tenant limits)',
            pos: [200, 100],
            instances: 3,
          },
          {
            id: 'ingest-gw',
            kind: 'load-balancer',
            label: 'Ingestion gateway',
            pos: [200, 300],
            instances: 3,
          },
          {
            id: 'app',
            kind: 'service',
            label: 'Application services (tenant context, scoped repositories)',
            pos: [420, 100],
            instances: 6,
          },
          {
            id: 'directory',
            kind: 'sql-db',
            label: 'Tenant directory and device registry',
            pos: [420, 0],
          },
          {
            id: 'kafka',
            kind: 'kafka',
            label: 'Kafka (positions keyed by vehicle)',
            pos: [420, 300],
            instances: 3,
          },
          {
            id: 'ingest',
            kind: 'worker',
            label: 'Ingestion workers (tenant from registry, quotas)',
            pos: [640, 300],
            instances: 6,
          },
          {
            id: 'jobs',
            kind: 'worker',
            label: 'Report and export workers (per-tenant limits, large-work pool)',
            pos: [640, 180],
            instances: 6,
          },
          {
            id: 'shared-db',
            kind: 'sql-db',
            label: 'Shared PostgreSQL (RLS, positions by day)',
            pos: [860, 100],
          },
          {
            id: 'shared-replica',
            kind: 'replica',
            label: 'Shared synchronous standby',
            pos: [1060, 100],
          },
          {
            id: 'report-replica',
            kind: 'replica',
            label: 'Report replica (asynchronous)',
            pos: [1060, 200],
          },
          {
            id: 'dedicated-db',
            kind: 'sql-db',
            label: 'Dedicated databases (ten largest tenants)',
            pos: [860, 300],
            instances: 10,
          },
          {
            id: 'redis',
            kind: 'redis',
            label: 'Live positions (tenant-scoped keys)',
            pos: [640, 0],
          },
          {
            id: 'files',
            kind: 'object-storage',
            label: 'Reports and exports (tenant prefixes)',
            pos: [1060, 300],
          },
          {
            id: 'mon',
            kind: 'monitoring',
            label: 'Per-tenant metrics, metering, canary tenants',
            pos: [200, 450],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'users',
            to: 'gw',
            kind: 'sync',
            label: 'HTTPS, token with organisation',
          },
          {
            id: 'e2',
            from: 'trackers',
            to: 'ingest-gw',
            kind: 'sync',
            label: 'device credential',
          },
          {
            id: 'e3',
            from: 'gw',
            to: 'app',
            kind: 'sync',
          },
          {
            id: 'e4',
            from: 'app',
            to: 'directory',
            kind: 'sync',
            label: 'where is this tenant',
          },
          {
            id: 'e5',
            from: 'app',
            to: 'shared-db',
            kind: 'sync',
            label: 'SET LOCAL tenant',
          },
          {
            id: 'e6',
            from: 'app',
            to: 'dedicated-db',
            kind: 'sync',
          },
          {
            id: 'e7',
            from: 'app',
            to: 'redis',
            kind: 'cache',
          },
          {
            id: 'e8',
            from: 'ingest-gw',
            to: 'kafka',
            kind: 'async-publish',
          },
          {
            id: 'e9',
            from: 'kafka',
            to: 'ingest',
            kind: 'consume',
          },
          {
            id: 'e10',
            from: 'ingest',
            to: 'directory',
            kind: 'sync',
            label: 'device registry',
          },
          {
            id: 'e11',
            from: 'ingest',
            to: 'shared-db',
            kind: 'sync',
            label: 'batched writes',
          },
          {
            id: 'e12',
            from: 'ingest',
            to: 'dedicated-db',
            kind: 'sync',
          },
          {
            id: 'e13',
            from: 'ingest',
            to: 'redis',
            kind: 'cache',
            label: 'last position',
          },
          {
            id: 'e14',
            from: 'shared-db',
            to: 'shared-replica',
            kind: 'replication',
          },
          {
            id: 'e15',
            from: 'jobs',
            to: 'report-replica',
            kind: 'sync',
            label: 'large reports',
          },
          {
            id: 'e19',
            from: 'shared-db',
            to: 'report-replica',
            kind: 'replication',
          },
          {
            id: 'e16',
            from: 'jobs',
            to: 'files',
            kind: 'sync',
          },
          {
            id: 'e17',
            from: 'mon',
            to: 'app',
            kind: 'observes',
          },
          {
            id: 'e18',
            from: 'mon',
            to: 'shared-db',
            kind: 'observes',
          },
        ],
      },
      whenToPrefer:
        'Many small tenants and a few large or regulated ones. The shared tier keeps the cost per small tenant low; the dedicated tier answers contractual isolation and contains the largest loads; one directory and one code path keep both manageable. This is the reference.',
      tradeoffs:
        'Isolation in the shared tier depends on every path being scoped correctly, so it needs structural controls and tests. Two tiers mean two kinds of operations, and moving tenants between them must be practised.',
    },
    {
      id: 'database-per-tenant',
      title: 'A database for every tenant',
      graph: {
        nodes: [
          {
            id: 'users',
            kind: 'client',
            label: 'Tenant users',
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
            id: 'app',
            kind: 'service',
            label: 'Application services',
            pos: [420, 120],
            instances: 6,
          },
          {
            id: 'directory',
            kind: 'sql-db',
            label: 'Tenant directory',
            pos: [420, 0],
          },
          {
            id: 'tenant-dbs',
            kind: 'sql-db',
            label: 'One database per tenant (1,400)',
            pos: [660, 120],
            instances: 1400,
          },
          {
            id: 'trackers',
            kind: 'client',
            label: 'Vehicle trackers',
            pos: [0, 260],
          },
          {
            id: 'ingest',
            kind: 'worker',
            label: 'Ingestion workers',
            pos: [420, 260],
            instances: 6,
          },
          {
            id: 'mon',
            kind: 'monitoring',
            label: 'Monitoring',
            pos: [200, 300],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'users',
            to: 'gw',
            kind: 'sync',
          },
          {
            id: 'e2',
            from: 'gw',
            to: 'app',
            kind: 'sync',
          },
          {
            id: 'e3',
            from: 'app',
            to: 'directory',
            kind: 'sync',
          },
          {
            id: 'e4',
            from: 'app',
            to: 'tenant-dbs',
            kind: 'sync',
          },
          {
            id: 'e5',
            from: 'ingest',
            to: 'tenant-dbs',
            kind: 'sync',
          },
          {
            id: 'e7',
            from: 'trackers',
            to: 'gw',
            kind: 'sync',
            label: 'positions',
          },
          {
            id: 'e8',
            from: 'gw',
            to: 'ingest',
            kind: 'async-publish',
          },
          {
            id: 'e6',
            from: 'mon',
            to: 'app',
            kind: 'observes',
          },
        ],
      },
      whenToPrefer:
        'Few tenants, each large or regulated, where per-tenant restore, deletion and encryption are worth their cost and contracts demand separation for everyone.',
      tradeoffs:
        'Every migration runs 1,400 times and can partly fail; connection pools multiply; small tenants cost far more than they pay; cross-tenant analytics needs a separate pipeline. Isolation of the data is strong, but caches, files and jobs still need tenant scoping.',
    },
    {
      id: 'cells',
      title: 'Cells: complete stacks that each serve a group of tenants',
      graph: {
        nodes: [
          {
            id: 'users',
            kind: 'client',
            label: 'Tenant users',
            pos: [0, 160],
          },
          {
            id: 'router',
            kind: 'load-balancer',
            label: 'Cell router (tenant to cell)',
            pos: [200, 160],
            instances: 3,
          },
          {
            id: 'directory',
            kind: 'nosql-db',
            label: 'Global tenant directory',
            pos: [200, 0],
          },
          {
            id: 'cell-a',
            kind: 'service',
            label: 'Cell A services (about 700 tenants)',
            pos: [450, 60],
            instances: 4,
          },
          {
            id: 'cell-b',
            kind: 'service',
            label: 'Cell B services (about 700 tenants)',
            pos: [450, 260],
            instances: 4,
          },
          {
            id: 'db-a',
            kind: 'sql-db',
            label: 'Cell A database',
            pos: [700, 60],
          },
          {
            id: 'db-b',
            kind: 'sql-db',
            label: 'Cell B database',
            pos: [700, 260],
          },
          {
            id: 'replica-a',
            kind: 'replica',
            label: 'Cell A standby',
            pos: [900, 60],
          },
          {
            id: 'replica-b',
            kind: 'replica',
            label: 'Cell B standby',
            pos: [900, 260],
          },
          {
            id: 'mon',
            kind: 'monitoring',
            label: 'Per-cell monitoring',
            pos: [450, 400],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'users',
            to: 'router',
            kind: 'sync',
          },
          {
            id: 'e2',
            from: 'router',
            to: 'directory',
            kind: 'sync',
          },
          {
            id: 'e3',
            from: 'router',
            to: 'cell-a',
            kind: 'sync',
          },
          {
            id: 'e4',
            from: 'router',
            to: 'cell-b',
            kind: 'sync',
          },
          {
            id: 'e5',
            from: 'cell-a',
            to: 'db-a',
            kind: 'sync',
          },
          {
            id: 'e6',
            from: 'cell-b',
            to: 'db-b',
            kind: 'sync',
          },
          {
            id: 'e7',
            from: 'db-a',
            to: 'replica-a',
            kind: 'replication',
          },
          {
            id: 'e8',
            from: 'db-b',
            to: 'replica-b',
            kind: 'replication',
          },
          {
            id: 'e9',
            from: 'mon',
            to: 'cell-a',
            kind: 'observes',
          },
          {
            id: 'e10',
            from: 'mon',
            to: 'cell-b',
            kind: 'observes',
          },
        ],
      },
      whenToPrefer:
        'The platform has grown so that one shared stack is too large a blast radius: a bad deployment or an overloaded database should affect only the tenants of one cell. Deployments roll out cell by cell.',
      tradeoffs:
        'More infrastructure to run and keep identical, a router and directory that every request depends on, and moves between cells to manage. At 1,400 tenants and this load, one shared tier plus a dedicated tier is enough; cells are the next step, not the first.',
    },
  ],
  checks: [
    {
      id: 'tenant-store',
      title: 'A service owns the tenant data store',
      check: {
        t: 'edge',
        from: {
          kind: ['service', 'worker'],
        },
        to: {
          kind: ['sql-db', 'nosql-db'],
        },
      },
      severity: 'required',
      rationale: 'Tenant data needs a durable store behind code that enforces the tenant context.',
    },
    {
      id: 'client-path',
      title: 'Users can reach a service',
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
      rationale: 'Every tenant request starts with a client; the diagram must show where it enters.',
    },
    {
      id: 'no-client-store',
      title: 'Clients do not reach stores or caches directly',
      check: {
        t: 'no-edge',
        from: {
          kind: 'client',
        },
        to: {
          kind: ['sql-db', 'nosql-db', 'redis', 'kafka', 'object-storage'],
        },
      },
      severity: 'anti-pattern',
      rationale: 'A client that reaches a store bypasses tenant resolution and every scoped repository.',
    },
    {
      id: 'edge-tier',
      title: 'Requests pass through a gateway or load balancer',
      check: {
        t: 'all-paths-through',
        from: {
          kind: 'client',
        },
        to: {
          kind: 'service',
        },
        through: {
          kind: ['api-gateway', 'load-balancer'],
        },
      },
      severity: 'recommended',
      rationale: 'Authentication and per-tenant rate limits belong in one place in front of the services.',
    },
    {
      id: 'store-redundant',
      title: 'Tenant data is replicated',
      check: {
        t: 'redundant',
        sel: {
          kind: ['sql-db', 'nosql-db'],
        },
      },
      severity: 'recommended',
      rationale: "A single database node puts every shared-tier tenant's data on one disk.",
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
      rationale: 'Noisy neighbours and fairness can only be managed if usage is measured per tenant.',
    },
  ],
  injections: [
    {
      id: 'cache-key-leak',
      kind: 'cross-tenant-exposure',
      narrative:
        'A new "depot summary" panel shows the vehicles currently at each depot. To make it fast, a developer caches each summary in Redis for 60 seconds under the key `depot-summary:{depotNumber}`. Depot numbers are chosen by each tenant and usually start at 1. Two days after release, a dispatcher at one haulage company calls support: the panel for their depot 1 lists registration plates they do not recognise.',
      ask: 'Contain the leak, establish its scope, decide who must be told, and fix it so that this class of mistake cannot recur.',
      reference:
        '**Contain:** disable the panel with its feature flag and delete every key with the `depot-summary:` prefix. The leak stops at once; no deployment is needed.\n\n**Scope:** for the two days, find which tenants requested which depot numbers, from request logs that carry the tenant and the path. Each cache entry was written by the first miss for that depot number after the previous one expired, so the logs (which record hit or miss) show which tenant wrote each entry; every hit served to another tenant is an exposure: list for each affected tenant whose data it saw and whose data was seen. The exposed data is registration plates and vehicle positions at a depot, which are linked to drivers and therefore personal data.\n\n**Tell:** Tachyline processes this data for its tenants, who are the controllers. Each affected tenant is informed without undue delay with what was exposed, to whom and for how long, so that it can decide whether to notify its supervisory authority (under the GDPR within 72 hours of becoming aware where feasible, unless the breach is unlikely to result in a risk) and its drivers.\n\n**Prevent:**\n- Cache keys are built only by a shared helper that takes the tenant from the request context and refuses to run without one: `t:{tenantId}:depot-summary:{depotNumber}`.\n- A lint rule or a code review check rejects direct calls to the cache client.\n- Every new endpoint gets a two-tenant test: the same identifiers in two tenants, asserting that each sees only its own data, with the cache enabled.\n- The canary tenants are extended to cached panels.',
      rubric: [
        {
          id: 'contain',
          text: 'Contains quickly by disabling the feature and purging the keys',
          weight: 2,
          level: 'must',
        },
        {
          id: 'scope',
          text: "Establishes which tenants saw which tenants' data from logs",
          weight: 2,
          level: 'senior',
        },
        {
          id: 'notify',
          text: 'Informs affected tenants as controllers and explains the 72-hour timeline is theirs to meet',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'structural',
          text: 'Makes tenant-scoped keys structural (a helper that requires the tenant) and tests with two tenants',
          weight: 3,
          level: 'must',
        },
      ],
      wrongTurns: [
        {
          text: 'Add the tenant id to this one key and move on',
          why: 'It fixes the instance and not the class: the next developer writes another key by hand.',
        },
        {
          text: 'Treat it as a bug, not an incident, because only registration plates were exposed',
          why: 'Plates and depot positions identify vehicles and their drivers; deciding that nothing needs to be reported belongs to the controllers, with the facts.',
        },
      ],
      studio: {
        initialState: 'A shared Redis cache; a new panel cached under keys built by hand from a depot number.',
        trigger:
          "Two tenants request depot 1 within 60 seconds of each other; the second is served the first tenant's summary.",
        symptoms:
          '- A customer reports unknown registration plates on their depot panel.\n- Cache hit rate for the panel is unusually high for a new feature.\n- No errors anywhere.',
        components: ['Depot summary endpoint', 'Redis cache', 'Request logs', 'Feature flags', 'Affected tenants'],
        reasoning:
          'Identifiers chosen by tenants collide across tenants. A cache key without the tenant turns a collision into an exposure, and nothing fails, so only a customer or a test with two tenants can notice.',
        mitigation: 'Disable the panel, purge the prefix, establish scope from logs, inform affected tenants.',
        correction:
          'Tenant-scoped key helper as the only way to build keys, a lint rule, two-tenant tests for every endpoint with caching enabled, canary tenants covering cached panels.',
        tradeoffs:
          'A mandatory helper and two-tenant tests slow every new feature slightly; leaving key construction to each developer is faster until the next leak.',
      },
    },
    {
      id: 'rls-bypass',
      kind: 'cross-tenant-exposure',
      narrative:
        'A new export worker for monthly reports connects to the shared database with the migration role, because it "needed access to every table". A query in it joins trips to vehicles and forgets the `tenant_id` condition on one side. Row-level security is enabled on all tables, so the team assumed it would catch such mistakes. The first monthly exports contain trips from several tenants.',
      ask: 'Why did row-level security not stop this? Fix the worker and the database configuration so that the second layer actually works.',
      reference:
        "Row-level security did not apply because of **who** ran the query. PostgreSQL does not apply row-level security to superusers or to roles with `BYPASSRLS`, and by default not to the **table owner** either; the migration role owns the tables. The policy existed and was never evaluated.\n\n**Fix the configuration:**\n- Workers and services connect as roles that own nothing and have no `BYPASSRLS`; only the migration job uses the owner role.\n- `ALTER TABLE ... FORCE ROW LEVEL SECURITY` on every tenant table, so that even the owner is subject to the policies.\n- A test in the pipeline that connects with each runtime role and asserts it cannot read rows of a tenant other than the one set.\n\n**Fix the worker:** it sets the tenant for each export with `SET LOCAL` in its own transaction and runs one tenant at a time. The query is corrected, but the point is that a missing condition now returns only the current tenant's rows instead of other tenants' rows.\n\n**Handle the exposure** like any cross-tenant leak: stop the exports, identify which tenants received which tenants' data, ask them to delete the files, and inform the affected tenants.",
      rubric: [
        {
          id: 'owner-bypass',
          text: 'Explains that superusers and BYPASSRLS roles always bypass RLS, and the table owner bypasses it unless FORCE ROW LEVEL SECURITY is set',
          weight: 3,
          level: 'must',
        },
        {
          id: 'runtime-role',
          text: 'Separates runtime roles from the owner role',
          weight: 2,
          level: 'must',
        },
        {
          id: 'per-tenant-tx',
          text: 'Runs exports per tenant with the tenant set per transaction',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'role-tests',
          text: 'Tests each runtime role against the policies',
          weight: 2,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Add the missing `tenant_id` condition to the query',
          why: 'Necessary, but row-level security was meant to catch exactly this mistake and still would not.',
        },
        {
          text: 'Give the worker `BYPASSRLS` explicitly so its behaviour is documented',
          why: 'That documents the hole instead of closing it.',
        },
      ],
      studio: {
        initialState:
          'Row-level security enabled on every tenant table; services connect as a non-owner role; a new worker uses the owner role.',
        trigger: 'A query in the export worker omits the tenant condition on one side of a join.',
        symptoms:
          '- Monthly exports contain trips of other tenants.\n- No policy violations or errors in the database log.\n- Other services show no leak.',
        components: ['Export worker', 'Database roles', 'Row-level security policies', 'Object storage with exports'],
        reasoning:
          'A leak only in the path that uses the owner role, with policies in place, points to the policies not being applied to that role rather than to a broken policy.',
        mitigation: 'Stop exports, switch the worker to a runtime role, force RLS on all tables, handle the exposure.',
        correction:
          'FORCE ROW LEVEL SECURITY everywhere, owner role only for migrations, per-role tests in the pipeline.',
        tradeoffs:
          'Forcing RLS on the owner means migrations or maintenance that must see all rows run with a role that has BYPASSRLS, which must then be tightly controlled.',
      },
    },
    {
      id: 'month-end-reports',
      kind: 'resource-saturation',
      narrative:
        "Before the redesign, on the old single database: on the first working day of the month at 08:00, the largest tenant (6,000 vehicles) starts 40 monthly reports at once, each scanning a month of positions. Within ten minutes the shared database runs at full CPU; the live map takes 9 seconds for every tenant, small tenants' reports time out, and ingestion writes slow down so that positions arrive late.",
      ask: "Restore service for the other tenants now, then change the platform so that one tenant's month-end cannot do this again.",
      reference:
        "**Now:** pause the large tenant's report jobs (they are queued, not lost), and cancel the running queries if CPU does not recover. Tell the tenant that its reports are delayed and when they will run.\n\n**Why it happened:** reports ran on the primary, in the shared pool, with no limit per tenant, all at the same moment. About 518 million positions per report, times 40, is far more than the shared database can scan in an hour while also serving everyone else.\n\n**Change:**\n- **Per-tenant concurrency limits** on report jobs (for example 2 at a time for the largest plan), and a **separate pool** for large reports.\n- Large reports read from a **replica**, never the primary.\n- **Pre-aggregation:** daily summaries per vehicle computed overnight, so a monthly report reads 30 rows per vehicle instead of 86,400.\n- **Move this tenant to the dedicated tier**, where its month-end affects only its own database. Its size and its contract both point there.\n- **Per-tenant metrics** and an alert when one tenant's share of database time exceeds a threshold.",
      rubric: [
        {
          id: 'pause-not-lose',
          text: "Pauses the tenant's jobs without losing them and communicates",
          weight: 2,
          level: 'must',
        },
        {
          id: 'limits',
          text: 'Adds per-tenant concurrency limits and a separate pool',
          weight: 3,
          level: 'must',
        },
        {
          id: 'read-path',
          text: 'Moves large reads off the primary and pre-aggregates',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'silo',
          text: 'Moves the tenant to the dedicated tier, justified by load and contract',
          weight: 2,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Scale the shared database up',
          why: 'The next month-end of a growing tenant fills the larger machine too; the cause is unbounded load from one tenant.',
        },
        {
          text: 'Forbid reports before 10:00',
          why: 'Every tenant then runs its reports at 10:00.',
        },
      ],
      studio: {
        initialState:
          'Before the redesign, the old single database serves the live map, ingestion and reports for nearly all 1,400 tenants, including the largest; report jobs have no per-tenant limit.',
        trigger: 'The largest tenant starts 40 monthly reports at 08:00 on the first working day.',
        symptoms:
          '- Shared database CPU at 100%.\n- Live map latency 9 seconds for all tenants; small reports time out.\n- Ingestion lag grows.\n- Database time by tenant shows one tenant above 80%.',
        components: ['Report workers', 'Shared database primary', 'Live map', 'Ingestion workers', 'Largest tenant'],
        reasoning:
          "Degradation for everyone that starts with one tenant's jobs, with database time dominated by that tenant, is a noisy neighbour, not a capacity shortage.",
        mitigation: "Pause and later reschedule the tenant's reports; cancel runaway queries.",
        correction:
          'Per-tenant limits, a large-work pool on a replica, daily pre-aggregation, and the dedicated tier for this tenant.',
        tradeoffs:
          "Limits make the largest tenant's reports slower than it might like; pre-aggregation adds an overnight job and a second copy of the truth that must be recomputed after late data.",
      },
    },
    {
      id: 'tenant-move-stale-directory',
      kind: 'partial-deployment',
      narrative:
        "The largest tenant is moved to a dedicated database. Its rows were copied with logical replication, verified, and at 02:00 its writes were frozen, replication caught up, the subscription was dropped, the directory was switched and the freeze lifted. Ingestion workers cache the directory for five minutes. For those five minutes, workers that had not reloaded kept writing the tenant's positions to the shared database, where nobody reads them any more. The next day the tenant reports gaps in its trips between 02:00 and 02:05.",
      ask: 'What went wrong in the move, how do you repair the data, and how should a move switch over so that no write can land in the old place?',
      reference:
        "**What went wrong:** the switch assumed that changing the directory changes every component's behaviour at once. Components with a cached copy kept the old location, and nothing in the old location refused the tenant's writes. For five minutes the tenant had **two writable locations**.\n\n**Repair:** the positions are not lost; they are in the shared database after 02:00. Copy them to the dedicated database (they are append-only, and copying them with `INSERT … ON CONFLICT DO NOTHING` is idempotent because the primary key includes vehicle and time), recompute the affected trips and drivers' hours, then delete them from the shared database. Tell the tenant what happened and that the gaps are filled.\n\n**A safe switch:**\n- The directory has a **version**; components reload on a change notification and report the version they use. The freeze is lifted only when every component reports the new version.\n- The **old location refuses** writes for a moved tenant: its tenant status there becomes `moved`, enforced in the database (a policy or trigger that rejects writes for that tenant), so a stale component fails loudly instead of writing silently.\n- After the switch, a **verification** compares counts per day between old and new for the moved tenant until the old data is deleted.",
      rubric: [
        {
          id: 'two-locations',
          text: 'Identifies that the tenant had two writable locations because of cached directory entries',
          weight: 3,
          level: 'must',
        },
        {
          id: 'repair',
          text: 'Repairs by copying the stray writes idempotently and recomputing derived data',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'versioned-switch',
          text: 'Lifts the freeze only when every component uses the new directory version',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'old-refuses',
          text: "Makes the old location refuse the moved tenant's writes",
          weight: 3,
          level: 'must',
        },
      ],
      wrongTurns: [
        {
          text: 'Lower the directory cache time to 10 seconds',
          why: 'It shortens the window without closing it, and adds load on the directory for every request.',
        },
        {
          text: "Delete the tenant's data from the shared database right after the switch",
          why: 'Stray writes would then fail or be lost silently, and there would be nothing to compare against.',
        },
      ],
      studio: {
        initialState:
          "The tenant's data copied and verified in a dedicated database; ingestion workers cache the directory for five minutes.",
        trigger: "The directory is switched at 02:00 and the tenant's write freeze is lifted immediately.",
        symptoms:
          "- Gaps in the tenant's trips between 02:00 and 02:05.\n- Positions for the tenant in the shared database after 02:00.\n- No errors in ingestion.",
        components: [
          'Tenant directory',
          'Ingestion workers',
          'Shared database',
          'Dedicated database',
          'Trip derivation',
        ],
        reasoning:
          'Data written after the switch to the old location by components that never errored means they did not know about the switch and nothing stopped them.',
        mitigation: 'Copy the stray positions to the new database, recompute trips, delete them from the old one.',
        correction:
          'Versioned directory with reload acknowledgements before unfreezing, and an old location that rejects writes for moved tenants.',
        tradeoffs:
          'Waiting for every component to acknowledge makes the freeze longer and a slow component can block the move; lifting the freeze early is faster and risks silent stray writes.',
      },
    },
  ],
  followUps: [
    {
      prompt:
        'A tenant leaves and asks for all its data to be deleted and for proof that it was. Walk through what you delete, where, and what you can prove.',
      difficulty: 'advanced',
      keyPoints: [
        'Rows in every table, positions in every partition, files under its prefix, search documents, cache keys, queued jobs, analytics copies, and Kafka topics, replicas and logs within their retention',
        'Backups cannot be edited: shared-tier copies expire within a stated retention; for dedicated tenants their encryption key is destroyed at departure, which makes every remaining backup copy unreadable at once',
        'Device credentials and users are revoked first, so nothing new arrives during deletion',
        'The proof is a record of each store, what was deleted and when, and the date the last backup containing the data expires',
      ],
    },
    {
      prompt:
        "Before onboarding a national carrier on the dedicated tier, the operations lead asks you to walk through the platform's operational readiness. Answer the questions they will ask.",
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means live map under 2 seconds for every tenant, ingestion lag in seconds, no tenant above its share of database time, canary tenants clean',
        'Safe to degrade: report latency, live map refresh rate, search; never violated: cross-tenant isolation in every path',
        'Most important failures: a cache or query that leaks across tenants, a noisy neighbour on report day, a stale directory during a move, a bad shared migration',
        'Access: tenant from the token; support access scoped, time-limited and visible to the tenant',
        'Sensitive data: positions are personal data processed for the tenants; breaches reported to them without undue delay',
        'Recovery: per-tenant point-in-time restore into a separate instance and reapplication; dedicated tenants restored on their own',
        'Rollout: expand-and-contract migrations on the shared tier first, then dedicated databases; canary tenants first',
        'Cost: about €10 per shared tenant and €900 per dedicated database a month at fictional prices, measured per tenant',
      ],
    },
    {
      prompt:
        'Which tenants would you move to the dedicated tier, and which would you never move? Give rules, not names.',
      difficulty: 'intermediate',
      keyPoints: [
        'Move tenants whose contract requires isolation or whose load visibly affects others',
        'Keep small tenants shared: a dedicated database would cost more than they pay',
        'Use measured share of database time and report volume, not vehicle count alone',
        'Make the price of the dedicated tier cover its cost',
      ],
    },
  ],
  references: [
    {
      title: 'PostgreSQL documentation: Row Security Policies',
      url: 'https://www.postgresql.org/docs/current/ddl-rowsecurity.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL documentation: Logical replication row filters',
      url: 'https://www.postgresql.org/docs/current/logical-replication-row-filter.html',
      kind: 'official',
    },
    {
      title: 'OWASP Multi-Tenant Security Cheat Sheet',
      url: 'https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html',
      kind: 'article',
    },
    {
      title: 'AWS whitepaper: SaaS Architecture Fundamentals',
      url: 'https://docs.aws.amazon.com/whitepapers/latest/saas-architecture-fundamentals/saas-architecture-fundamentals.html',
      kind: 'official',
    },
    {
      title: 'Regulation (EU) 2016/679 (GDPR), Articles 28 and 33',
      url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj',
      kind: 'spec',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references', 'rubric'],
    fingerprint: '772789eeee99f057',
    limitations:
      'Part 7A, two review rounds. An independent model recomputed capacity and cost, checked variants against the checks, and checked claims against PostgreSQL row security, current_setting, row filters and logical replication security, and OWASP (fetched); GDPR articles and Kafka from knowledge. Prices fictional. Cross-design pass fixes verified. No human review.',
  },
  studio: {
    statements: [
      {
        id: 'fleet-features',
        kind: 'requirement',
        category: 'behaviour',
        text: "Ingest vehicle positions and offer live maps, trips, drivers' hours, maintenance, reports and a customer portal to each tenant.",
      },
      {
        id: 'no-cross-tenant',
        kind: 'requirement',
        category: 'security',
        text: "No tenant's data is ever visible to another tenant in any path: request, job, cache, search, file, export, log or support tool.",
      },
      {
        id: 'fairness',
        kind: 'requirement',
        category: 'latency',
        text: "No tenant's load pushes another tenant's live map above 2 seconds or its reports past their deadline.",
      },
      {
        id: 'tenant-recovery',
        kind: 'requirement',
        category: 'recovery',
        text: "One tenant's data can be restored to a point in the last 14 days without affecting others, and deleted everywhere within 30 days of departure.",
      },
      {
        id: 'dedicated',
        kind: 'requirement',
        category: 'compliance',
        text: 'Tenants on the dedicated tier have their own database and backups with their own key; shared components other than Kafka (keyed by vehicle, tenant attached before storage) hold their data only under tenant-scoped keys.',
      },
      {
        id: 'out-of-scope',
        kind: 'exclusion',
        category: 'behaviour',
        text: 'Routing optimisation, billing tenants and tracker firmware are out of scope.',
      },
      {
        id: 'volume',
        kind: 'assumption',
        category: 'traffic',
        text: '120,000 vehicles across 1,400 tenants, one position every 30 seconds, the largest tenant 6,000 vehicles and the median 25.',
      },
      {
        id: 'registry',
        kind: 'assumption',
        category: 'security',
        text: 'Every tracker has its own credential and is registered to exactly one vehicle and tenant.',
      },
      {
        id: 'restore-granularity',
        kind: 'assumption',
        category: 'recovery',
        text: 'Unresolved: whether tenants expect to restore single records themselves or only ask support for a full restore. The design assumes support-driven restores.',
      },
      {
        id: 'analytics',
        kind: 'assumption',
        category: 'compliance',
        text: 'Unresolved: whether Tachyline may use pseudonymised positions across tenants for product analytics; the contracts do not say.',
      },
      {
        id: 'postgres-skills',
        kind: 'constraint',
        category: 'other',
        text: 'The team runs PostgreSQL, Kafka and Redis today and has no experience operating a separate time-series database.',
      },
    ],
    invariants: [
      "Every request, job and position is bound to exactly one tenant from a trusted source: the token's organisation, the job's required tenant field, or the device registry.",
      'A query without a tenant context returns nothing: enforced by row-level security on every table with a non-owner runtime role, FORCE ROW LEVEL SECURITY and SET LOCAL per transaction.',
      'Cache keys, file paths and search queries are scoped to the tenant: enforced by shared builders and a search wrapper that require a tenant context, and a lint rule against direct client calls. Logs exclude position and plate payloads, and staff access to logs is controlled.',
      'Uniqueness and references never cross tenants: enforced by keys that include the tenant id.',
      'A tenant has exactly one writable location: enforced by the directory with versioned reloads, and by old locations refusing writes for moved tenants.',
      'No tenant can use more than its share of shared capacity: enforced by per-tenant rate limits, ingestion quotas, job concurrency limits and a per-plan statement timeout.',
    ],
    workflows: [
      {
        title: 'Serving a request for a tenant',
        steps: [
          "The gateway verifies the token and takes the tenant from its organisation claim, then applies the tenant's rate limit.",
          "The service looks up the tenant's database in the directory.",
          'It opens a transaction, runs SET LOCAL for the tenant, and calls scoped repositories.',
          'Row-level security filters every query; cache reads use tenant-scoped keys.',
        ],
      },
      {
        title: 'Ingesting a position',
        steps: [
          'The tracker authenticates with its own credential and sends a batch of positions.',
          'The gateway publishes them to Kafka keyed by vehicle.',
          "A worker looks up the device's vehicle and tenant in the registry and checks the tenant's quota.",
          "It writes the batch to the tenant's database and updates last positions in Redis.",
        ],
      },
      {
        title: 'Restoring one tenant',
        steps: [
          'Restore the database to a point in time into a separate instance.',
          "Extract the tenant's rows for the affected tables.",
          'Reapply them to production in a transaction scoped to the tenant, without overwriting later changes.',
          "Record the restore in the tenant's audit log.",
        ],
      },
      {
        title: 'Moving a tenant to the dedicated tier',
        steps: [
          "Create the dedicated database and copy the tenant's rows with logical replication filtered by tenant.",
          'Verify counts and checksums per table and per day.',
          "Freeze the tenant's writes, wait for replication to catch up, drop the subscription, switch the directory, and wait until every component reports the new version.",
          "Mark the tenant as moved in the shared database so it refuses the tenant's writes, then lift the freeze; compare counts and delete the old rows later.",
        ],
      },
    ],
    decisions: [
      {
        id: 'isolation-model',
        topic: 'Shared tables, schema per tenant, database per tenant or cells',
        considerations:
          "The forces are 1,400 tenants of very different sizes, a contractual demand for isolation from a few, a small team, and cost per small tenant.\n\nA sound record weighs shared tables with row-level security (cheapest, isolation depends on every path), schema per tenant (separation in one cluster, migrations multiplied), database per tenant (strong separation, high cost and operations), and cells (limits the blast radius, a platform of its own). Mixing a shared tier with a dedicated tier behind one directory is a common answer.\n\n**Reversibility:** tiers behind a directory make moving one tenant routine; changing the model for everyone is a long project. **Validate** with the cost per tenant and the share of database time of the largest tenants. **Reconsider** when the shared tier's blast radius or a regulation makes cells or more silos necessary.",
        rubric: [
          {
            id: 'size-spread',
            text: 'Uses the spread of tenant sizes and contracts in the choice',
            weight: 3,
            level: 'must',
          },
          {
            id: 'every-path',
            text: 'States that data isolation alone does not cover caches, files and jobs',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'cost',
            text: 'Counts the cost per tenant of each model',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'enforcement',
        topic: 'Where tenant isolation is enforced',
        considerations:
          'The forces are many developers, many paths, and a leak that has already happened.\n\nA sound record weighs filters written in each query (simple, depends on memory), scoped repositories and builders that require a tenant context (structural in code), row-level security in the database (a second layer, needs correct roles), and separate databases (strongest, costly). Most designs combine the middle two.\n\n**Reversibility:** adding row-level security later is possible table by table. **Validate** with two-tenant tests in every path and canary tenants. **Reconsider** a path that keeps producing near misses: give it a stronger boundary.',
        rubric: [
          {
            id: 'structural',
            text: 'Makes isolation structural rather than a matter of remembering',
            weight: 3,
            level: 'must',
          },
          {
            id: 'second-layer',
            text: 'Adds a second layer below the application (row-level security, per-tenant roles, schemas or databases) and configures it correctly',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'tests',
            text: 'Proves isolation with tests that use two tenants',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'noisy-neighbours',
        topic: 'How load is contained per tenant',
        considerations:
          'The forces are fairness, a few very large tenants, synchronised schedules, and tenants paying different prices.\n\nA sound record weighs per-tenant rate limits and quotas (cheap, must be tuned per plan), separate pools for large work (protects the common path), moving heavy tenants to their own resources (strongest, costs more), and pre-aggregation (reduces work for everyone).\n\n**Reversibility:** limits and pools are configuration and easy to change. **Validate** with per-tenant metrics on the busiest morning of the month. **Reconsider** limits when tenants routinely hit them while capacity is free.',
        rubric: [
          {
            id: 'limits',
            text: "Bounds each tenant's use of shared capacity",
            weight: 3,
            level: 'must',
          },
          {
            id: 'heavy-work',
            text: 'Separates heavy work from the latency-sensitive path',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'measure',
            text: 'Measures usage per tenant to tune limits',
            weight: 1,
            level: 'senior',
          },
        ],
      },
      {
        id: 'tenant-move',
        topic: 'How a tenant is moved between tiers',
        considerations:
          'The forces are a tenant that must not lose data or see a long outage, other tenants that must not notice, and components that cache where tenants live.\n\nA sound record weighs a dump and restore during a maintenance window (simple, hours of downtime for the tenant), filtered logical replication with a short per-tenant freeze (minutes, needs a careful switch), and application-level dual writes (no freeze, two writers and reconciliation).\n\n**Reversibility:** a move can be reversed the same way until the old rows are deleted. **Validate** with a rehearsal on a copy and counts compared per day. **Reconsider** dual writes only if even a short freeze is unacceptable.',
        rubric: [
          {
            id: 'one-writer',
            text: 'Keeps one source of truth at every moment: one writable location, or with dual writes a declared authoritative side and reconciliation',
            weight: 3,
            level: 'must',
          },
          {
            id: 'switch',
            text: 'Designs the switch so that every component uses the new location before writes resume',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'verify',
            text: 'Verifies the copy before and after the switch',
            weight: 2,
            level: 'senior',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-every-path',
        text: 'Tenant isolation is designed for every path (requests, jobs, ingestion, caches, files, search, exports, logs, support), not only for queries',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-trusted-tenant',
        text: 'The tenant always comes from a trusted source and a missing tenant fails closed',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-fit-models',
        text: 'Isolation models are chosen per tenant group by size, contract and cost, behind one code path',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-fairness',
        text: 'Load is bounded per tenant and measured, so noisy neighbours are seen and contained',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-tenant-ops',
        text: 'Restore, deletion and moves work for one tenant at a time and are rehearsed',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-breach-roles',
        text: 'The design knows who must be told about a leak and that the tenants are the controllers',
        weight: 2,
        level: 'staff',
      },
    ],
  },
})
