import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'infrastructure-as-code-and-managed-services',
    title: 'Infrastructure as code and managed services: plans, drift and failure semantics',
    objectives: [
      { concept: 'infrastructure-as-code', objective: 'iac-state-drift' },
      { concept: 'infrastructure-as-code', objective: 'iac-plan-review' },
      { concept: 'managed-service-semantics', objective: 'ms-failure' },
      { concept: 'managed-service-semantics', objective: 'ms-limits' },
    ],
    level: 3,
    prerequisites: ['availability-redundancy'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['availability-redundancy'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [
          { kind: 'question', id: 'infra-delivery-005' },
          { kind: 'question', id: 'infra-delivery-004' },
        ],
      },
      {
        id: 'iac',
        type: 'explanation',
        title: 'State, plans and drift',
        depths: {
          refresher: [
            '- Infrastructure as code declares the desired infrastructure; the tool’s **state** maps each declared resource to a real one.',
            '- `terraform plan` refreshes the state from the real resources, compares with the configuration and proposes actions; `apply` performs them.',
            '- Plan symbols: `+` create, `-` destroy, `~` update in place, `-/+` replace (destroy, then create). `# forces replacement` names the attribute responsible.',
            '- **Drift** is a change made outside the tool; the plan reports it and proposes to undo it.',
            '- Backends with **locking** stop two runs from writing the state at once.',
          ].join('\n'),
          foundational: [
            'Infrastructure as code (IaC) treats servers, networks and databases like application code: written down, reviewed, versioned and applied by a pipeline. Terraform, the example in this lesson, is **declarative**: the configuration describes what should exist, and the tool works out how to get there.',
            '',
            '**State.** Terraform records, for each resource in the configuration, which real object it manages. The state lives in a backend, usually remote, and backends that support **locking** take a lock for every operation that could write the state. If the lock cannot be taken, Terraform does not continue, so two engineers cannot corrupt the state by applying at once.',
            '',
            '**Plan.** A normal plan first reads the current attributes of every managed object from the provider, then compares them with the configuration, then proposes the actions that would make reality match. A plan changes nothing; saving it with `-out` lets a pipeline apply exactly what was reviewed.',
            '',
            '**Reading the symbols.** `~` means the provider can change the attribute on the existing object. `-/+` means it cannot: Terraform will destroy the object and create a new one, and the header says the resource "must be replaced". For a stateless resource this is harmless; for a database it means a new, empty database unless something else restores the data.',
            '',
            '**Drift.** If someone changes a managed resource by hand, the next plan begins with "Objects have changed outside of Terraform" and then proposes to set the attribute back to what the configuration says. A `-refresh-only` plan and apply records the real values in the state without touching infrastructure, but the configuration still decides the next normal plan. Drift is resolved by a person: either put the change into the code, or revert it deliberately.',
            '',
            '**Common misconceptions.** "Terraform only compares code with its state file": a normal plan refreshes from the real resources first. "A plan for an existing database never deletes it": it does whenever an argument cannot be changed in place. "Terraform sees everything in the account": it sees what it manages; a resource created by hand is invisible until imported.',
          ].join('\n'),
          mechanism: [
            '**Lifecycle arguments.** Three settings change how Terraform treats replacements and updates:',
            '',
            '- `create_before_destroy`: by default Terraform destroys the old object and then creates the replacement, leaving a gap. This setting reverses the order. It is not the default because many resources have unique names, and Terraform cannot detect those constraints: a second database with the same identifier cannot exist next to the first. It moves no data.',
            '- `prevent_destroy`: Terraform rejects any plan that would destroy the object. It lives in the configuration, not in the state, so deleting the resource block also deletes the protection. Pair it with provider-side deletion protection, which the cloud API enforces whatever the tool does.',
            '- `ignore_changes`: attributes listed here are ignored when planning updates, for values another process manages on purpose.',
            '',
            '**Environment parity.** If staging and production use the same module, with differences only in variables such as sizes and counts, and each has its own state applied by the same pipeline, then a destructive plan appears in staging first. When staging does not show what production shows, the environments were built differently, and that is a finding in itself.',
          ].join('\n'),
        },
        simplifications: [
          'Modules, workspaces and importing existing resources are only mentioned.',
          'Other IaC tools (CloudFormation, Pulumi, OpenTofu) differ in syntax and details; the ideas carry over, the commands do not.',
        ],
      },
      {
        id: 'plan-symbols',
        type: 'diagram',
        title: 'What each plan action means for a stateful resource',
        purpose:
          'Focus on the replace row. The same symbol that is harmless for a load-balancer rule means data loss for a database unless something outside the plan keeps the data.',
        exhibit: {
          id: 'symbols',
          kind: 'table',
          title: 'Terraform plan actions',
          columns: ['Symbol', 'Action', 'For a stateless resource', 'For a database'],
          rows: [
            ['+', 'create', 'new object', 'new, empty database'],
            ['~', 'update in place', 'changed attribute, same object', 'same data; the change may still restart or briefly interrupt the instance'],
            ['-/+', 'destroy, then create replacement', 'short gap, then a new object', 'existing data gone unless restored; clients may reconnect to an empty database under the same name'],
            ['-', 'destroy', 'object removed', 'data gone unless a snapshot or backup survives'],
          ],
          caption: 'Symbols as documented for terraform plan. Whether an update interrupts the service depends on the provider and the attribute.',
        },
        alt: 'A table of four plan actions. Plus creates a new object, or a new empty database. Tilde updates in place, keeping the same object and its data, although some updates may restart the instance. Minus slash plus destroys and then creates a replacement: a short gap for a stateless resource, but for a database the existing data is gone unless restored, and clients may reconnect to an empty database under the same name. Minus destroys the object, and for a database the data is gone unless a snapshot or backup survives.',
      },
      {
        id: 'managed',
        type: 'explanation',
        title: 'Managed services: what the provider runs and what stays with you',
        depths: {
          refresher: [
            '- A managed service moves operating work (patching, backups, failover) to the provider, not responsibility for the outcome.',
            '- Read the documented semantics: failover duration and what clients see, backup and point-in-time recovery per plan, restore downtime, quotas and the throttling response, retention.',
            '- Providers publish a **shared responsibility** split; data, access control, query design, client behaviour and integrations stay with the customer.',
            '- Turn every documented limit into a client behaviour or an alert.',
          ].join('\n'),
          foundational: [
            'Renting a database or a queue from a cloud provider removes work, but the failure modes do not disappear; they move into the provider’s documentation. Reading that documentation is part of the design.',
            '',
            '**Failover takes time and drops connections.** AWS documents that a Multi-AZ RDS instance fails over to a synchronous standby in another zone, that failover times are typically 60 to 120 seconds (longer with large transactions or a lengthy recovery), and that the DNS record of the instance is changed to point at the standby, so existing connections must be re-established. It also warns that some JVM configurations cache DNS lookups until restart and recommends a time-to-live of no more than 60 seconds. A client that cannot reconnect, or keeps resolving the old address, turns a two-minute failover into a long outage.',
            '',
            '**Backups depend on the plan, and restores cost downtime.** Supabase, for example, documents daily backups for its Pro, Team and Enterprise plans (kept 7, 14 and up to 30 days), and point-in-time recovery as a paid add-on that archives write-ahead log files every two minutes by default, so the worst-case recovery point is about two minutes. Restores make the project inaccessible, with downtime that grows with database size, and restoring to an earlier point replaces the current data. Its backups page describes no automatic backups for free projects; it recommends regular exports with the CLI.',
            '',
            '**Quotas answer with throttling.** Supabase Auth limits most endpoints per client IP address (the token endpoint, for example, at 150 requests per 5 minutes with bursts), and answers excess requests with HTTP 429. Throttling is documented behaviour, not an outage: clients should back off rather than retry immediately.',
            '',
            '**Shared responsibility.** Supabase’s shared responsibility model lists what the provider does (infrastructure, Postgres backups and observability) and what the customer must do: apply row-level security and manage access, keep keys safe, provision enough compute, design indexes and queries, and monitor third-party integrations, which the provider says it does not monitor.',
            '',
            '**Common misconceptions.** "Managed means highly available": availability options and their behaviour depend on the plan and the configuration. "Managed means backed up": check which plan includes backups and whether the backups have been restored. "The provider will notice our problem": it watches its infrastructure, not your queries, quotas or consumers.',
          ].join('\n'),
          production: [
            '**The Academy’s own cloud sync as a case.** This application has an optional cloud sync, documented in `docs/SYNC_ARCHITECTURE.md`, `docs/SYNC_THREAT_MODEL.md`, `docs/CLOUD_SYNC_SETUP.md` and `docs/PRIVACY.md`. It is a small example of designing around a managed service’s documented limits. The setup guide states that, as of Part 6.1, production sync is not configured and not verified, so what follows describes the design, not an operating record. Everything below is taken from those documents.',
            '',
            '- **The service.** One Supabase project provides authentication (GitHub sign-in through Supabase Auth) and PostgreSQL behind PostgREST, with row-level security on every table. The setup guide was written with the free plan in mind, and tells the operator to check the provider’s current terms.',
            '- **Availability is not on the critical path.** The browser’s IndexedDB stays the immediate store, so a cloud outage never blocks a save. Pending changes stay local, and the app shows "Cloud temporarily unavailable". The threat model lists a cloud outage or paused project as a handled case: local study never waits for the cloud. The documents do not describe a standby or failover for the project, and the design does not rely on one.',
            '- **The provider’s backups are not assumed.** The setup guide states that the free plan has no automatic database backups. The Academy therefore keeps its own bounded history: at most 7 backups and 30 days per user (the newest backup is never pruned, so it can be older than 30 days), taken before resets, restores and conflicting pushes, and at most once a day otherwise. The architecture document is explicit that these copies live in the same database and are not an independent off-site recovery system, and the threat model makes no claim that all data can be recovered. Learners are told to export a file from time to time.',
            '- **Limits are handled on the client.** The sync debounces writes for 30 seconds, coalesces them, and retries at most five times with bounded backoff; snapshots above 5 MiB are refused by the server and checked before sending. The threat model records as an accepted risk that PostgREST requests are not rate-limited per user, beyond the free plan’s quotas, while Supabase Auth has per-IP limits.',
            '- **Plan behaviour is documented as a risk.** An inactive free project pauses after a week; sync then fails until the owner resumes it, while local study continues.',
            '',
            'Read against the shared responsibility model, the split is visible: the provider runs the database and authentication; the Academy’s design supplies access control (row-level security), size limits, client backoff, its own bounded backups and an offline-first path; the operator chooses the region and plan and resumes a paused project; the learner keeps exports. What the documents do not claim matters as much: no recovery guarantee, no end-to-end encryption, and no compliance claim from choosing a region.',
          ].join('\n'),
        },
        simplifications: [
          'Provider figures are quoted from their documentation as fetched on 2026-12-12 and change over time; check the current pages before relying on them.',
          'High-availability options for Supabase projects are not described here, because neither the Academy’s documents nor the pages read for this lesson cover them.',
        ],
      },
      {
        id: 'responsibility-table',
        type: 'diagram',
        title: 'Who handles what in the Academy’s cloud sync',
        purpose:
          'Follow each row from left to right: the provider runs the service, but most of the protection against its documented limits comes from the application’s own design and from the operator and learner.',
        exhibit: {
          id: 'responsibility',
          kind: 'table',
          title: 'Shared responsibility for the optional cloud sync, from the repository documents',
          columns: ['Concern', 'Provider (Supabase)', 'Academy design', 'Operator and learner'],
          rows: [
            ['Outage or paused project', 'runs the service; free projects pause after a week idle', 'local-first: saves never wait; "Cloud temporarily unavailable"', 'operator resumes the project'],
            ['Backups', 'no automatic backups on the free plan', '7 backups, 30 days, same database; not off-site', 'learner exports a file from time to time'],
            ['Request limits', 'per-IP limits on Auth; plan quotas', '30 s debounce, coalescing, 5 retries with bounded backoff, 5 MiB snapshot limit', 'none'],
            ['Access control', 'provides row-level security', 'policies on every table; writes only through functions keyed to the signed-in user', 'operator may close new sign-ups'],
            ['Region and compliance', 'offers regions', 'makes no compliance claim', 'operator chooses the region'],
          ],
          caption: 'Summarised from docs/SYNC_ARCHITECTURE.md, docs/SYNC_THREAT_MODEL.md, docs/CLOUD_SYNC_SETUP.md and docs/PRIVACY.md.',
        },
        alt: 'A table of five concerns for the Academy cloud sync. Outage or paused project: the provider runs the service and pauses idle free projects; the Academy design keeps saves local; the operator resumes the project. Backups: the free plan has no automatic backups; the Academy keeps seven backups for thirty days in the same database; learners export files. Request limits: the provider limits Auth per IP and applies plan quotas; the Academy debounces, coalesces, retries five times with backoff and limits snapshots to five mebibytes. Access control: the provider offers row-level security; the Academy applies policies on every table. Region: the provider offers regions; the Academy makes no compliance claim; the operator chooses.',
      },
      {
        id: 'worked-semantics',
        type: 'worked-example',
        title: 'Worked example: reading a managed database’s documentation before launch',
        problem:
          'A team will run a Java order service on a managed PostgreSQL instance with a synchronous standby in a second zone, the RDS Multi-AZ setup documented by AWS. Turn the documented failover behaviour into concrete client and operational requirements.',
        assumptions: [
          'The service uses a connection pool and connects through the instance’s DNS name.',
          'The team’s SLO allows a few minutes of errors per month.',
        ],
        steps: [
          {
            text: 'Note the documented behaviour: failover typically takes 60 to 120 seconds, the DNS record moves to the standby, and existing connections must be re-established.',
            why: 'These three facts are the contract. Everything else is derived from them.',
          },
          {
            text: 'Make the client survive it: the pool must detect broken connections and open new ones, and the JVM must re-resolve DNS, with a cache time-to-live of no more than 60 seconds as AWS recommends.',
            why: 'Without re-resolution, the client keeps connecting to the old primary’s address long after the failover has finished.',
            learnerCompletes: true,
          },
          {
            text: 'Make requests survive it: short connection and statement timeouts, a bounded retry with backoff for idempotent operations, and a clear error for the rest.',
            why: 'A two-minute failover should cost two minutes of degraded service, not threads blocked on dead sockets and a retry storm when the database returns.',
          },
          {
            text: 'Make operations see it: subscribe to the provider’s failover events, know that maintenance can also trigger a failover, and rehearse one with a reboot with failover before launch.',
            why: 'A behaviour that has never been exercised is a claim; a rehearsal measures the real impact on the service.',
          },
        ],
        result:
          'A list of requirements that comes straight from the documentation: reconnecting pool, DNS time-to-live of at most 60 seconds, timeouts and bounded retries, failover events wired to alerts, and a rehearsed failover with its measured impact.',
        incorrectApproach: {
          approach: 'Rely on "automatic failover" and change nothing in the client, since the provider handles high availability.',
          whyItFails:
            'The provider moves the database; it cannot reconnect your pool or flush your DNS cache. Clients that keep stale connections or a cached address stay broken after the database has recovered.',
        },
      },
      {
        id: 'apply-plan',
        type: 'application',
        title: 'Application: review a destructive plan',
        item: { kind: 'question', id: 'infra-delivery-010' },
      },
      {
        id: 'transfer-queue',
        type: 'transfer',
        title: 'Transfer: a managed queue with a quota',
        item: { kind: 'question', id: 'infra-delivery-011' },
        shift:
          'The managed service is a queue rather than a database, so the documented limits that matter are a send quota, retention and at-least-once delivery instead of failover time and backups.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A normal plan refreshes, compares and proposes; read `~` as in place and `-/+` as destroy then create, and find the attribute that forces it.',
          'Guard stateful resources with prevent_destroy, provider deletion protection and final snapshots; create_before_destroy moves no data.',
          'Drift is resolved by a person: codify the manual change or revert it deliberately.',
          'A managed service documents its failure semantics: failover time and reconnection, backups per plan, restore downtime, quotas and throttling.',
          'Turn each documented limit into a client behaviour or an alert, and write down which side of the shared responsibility owns it.',
        ],
      },
    ],
    completion: { attempt: ['apply-plan', 'transfer-queue'] },
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: '9dba8277fb2bcf89',
    },
  },
])
