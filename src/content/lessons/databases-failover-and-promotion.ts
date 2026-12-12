import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'databases-failover-and-promotion',
    title: 'Database failover: promotion, lost commits and fencing',
    objectives: [
      { concept: 'replication', objective: 'rep-failover' },
      { concept: 'replication', objective: 'rep-fencing' },
    ],
    level: 3,
    prerequisites: ['distributed-system-model'],
    minutes: 35,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on, after the replication lesson',
        concepts: ['distributed-system-model'],
      },
      {
        id: 'promotion',
        type: 'explanation',
        title: 'What promotion does, and what it cannot do',
        depths: {
          refresher: [
            '- **Promotion** makes a standby the primary. It replays all the WAL it has (received or available in its archive), starts a **new timeline** and accepts writes.',
            '- With **asynchronous** replication, commits the standby had not received are **missing** after promotion, although clients were told they succeeded. RPO ≈ the worst receive lag; acknowledged commits at risk ≈ write rate × that lag.',
            '- In PostgreSQL, `synchronous_commit = on` waits for a standby **only if** `synchronous_standby_names` names one.',
            '- Promotion without **fencing** the old primary can leave **two writable primaries** (split brain). DNS changes are not fencing.',
            '- The old primary rejoins only after **`pg_rewind`** (needs `wal_log_hints` or data checksums, configured beforehand) or a new base backup; extract its extra transactions first.',
          ].join('\n'),
          foundational: [
            'A standby that streams WAL from the primary can take over when the primary fails. **Promotion** (`pg_promote()` in PostgreSQL) tells the standby to finish replaying all the WAL it has (received, or available in its archive or `pg_wal`), leave recovery, and start accepting writes on a **new timeline**. Everything else about a failover, detecting the failure, deciding to promote, redirecting clients and stopping the old primary, is done by people or by a failover manager.',
            '',
            '**What can be lost.** With **asynchronous** replication the primary acknowledges a commit as soon as its own WAL is flushed. The standby receives it a little later, usually within a second. If the primary is lost in between, promotion cannot recover what never arrived: transactions the client saw as committed are gone. So the recovery point objective is the worst **receive** lag (in PostgreSQL, `write_lag` or `flush_lag` in `pg_stat_replication` approximate it), and the acknowledged commits at risk are roughly the write rate multiplied by that lag. Replay lag does not add to it, because promotion replays what was received first; it adds to recovery time.',
            '',
            'A common surprise in PostgreSQL: `synchronous_commit = on` is the default, but it waits for a standby **only if** `synchronous_standby_names` lists one. With that setting empty, replication is asynchronous whatever `synchronous_commit` says. Naming a synchronous standby, or a quorum such as `ANY 1 (s1, s2)`, makes acknowledged commits survive the loss of the primary, provided `synchronous_commit` is `on` or `remote_apply` for those transactions (it can be lowered per transaction) and the failover promotes a standby that has them (with a quorum, only some standbys have each commit, so promote the most advanced one). The price is a network round trip on every commit, and blocked commits when no synchronous standby is available.',
            '',
            '**Split brain.** A primary that has merely lost contact with the monitoring system or the standby may still be running and reachable by some clients. If the standby is promoted while the old primary still accepts writes, there are two primaries with diverging histories: the same key can now hold different rows on each. The PostgreSQL documentation says the old primary must be prevented from coming back as a primary; the usual name is **STONITH** ("shoot the other node in the head"). In practice fencing means powering it off or isolating it through the infrastructure, or using a failover manager whose leader lease makes a primary demote itself when it can no longer renew the lease. Changing DNS is not fencing: clients keep open connections and cache answers.',
            '',
            '**What clients see.** Connections break. Pools must notice and reconnect, preferably to a name or endpoint that follows the primary. Transactions in flight when the primary failed have an unknown outcome, so retries must be idempotent and some outcomes must be checked against the new primary.',
            '',
            '**Bringing the old primary back.** It is on the old timeline and may contain transactions the new primary never saw. Extract them for reconciliation first, because resynchronising overwrites them. Then use `pg_rewind`, which works only if the old primary ran with `wal_log_hints = on` or data checksums (both off by default in PostgreSQL 17, so they must be configured before any failure), or take a new base backup, and attach it as a standby of the new primary.',
            '',
            '**Common misconceptions.** "Streaming replication means no data loss": only synchronous replication does. "Failover is a DNS change": without fencing it is how split brain starts. "Replay lag is the data at risk": received WAL is replayed on promotion.',
          ].join('\n'),
        },
        simplifications: [
          'Failover managers (Patroni and others) and managed services automate detection, leases and fencing; their configuration is not covered.',
          'Logical replication, cascading standbys and quorum commit details are left out.',
        ],
      },
      {
        id: 'failover-timeline',
        type: 'diagram',
        title: 'An asynchronous failover, as two PostgreSQL servers recorded it',
        purpose:
          'Follow row 3 and row 4. Row 3 was acknowledged by the old primary and is missing after promotion; row 4 exists twice with different contents because nobody fenced the old primary.',
        exhibit: {
          id: 'timeline',
          kind: 'table',
          title: 'Local reproduction on PostgreSQL 17.2: one primary, one asynchronous standby',
          columns: ['Step', 'Old primary', 'Standby, then new primary'],
          rows: [
            ['Rows 1 and 2 committed', 'rows 1, 2', 'rows 1, 2 (in recovery)'],
            ['Network between them cut; row 3 committed', 'rows 1, 2, 3; commit acknowledged', 'rows 1, 2'],
            ['Standby promoted with pg_promote()', 'still running, timeline 1', 'rows 1, 2; accepts writes, timeline 2'],
            ['Each server receives an insert of row 4', 'rows 1, 2, 3, 4 ("old primary")', 'rows 1, 2, 4 ("new primary")'],
          ],
          caption:
            'Recorded in docs/verification/part7/failover-and-fk.md. pg_stat_replication showed sync_state = async; synchronous_standby_names was empty.',
        },
        alt: 'A table of four steps on two servers. After rows 1 and 2 replicate, the network is cut and row 3 is committed only on the old primary. The standby is promoted to timeline 2 and contains rows 1 and 2 only. Both servers then accept an insert of row 4 with different contents, so the old primary holds rows 1, 2, 3 and 4 and the new primary holds rows 1, 2 and 4.',
      },
      {
        id: 'worked-runbook',
        type: 'worked-example',
        title: 'Worked example: deciding and executing a failover',
        problem:
          'A ledger service uses PostgreSQL with one asynchronous standby. At 09:14 the primary stops answering health checks; the standby reports that it last received WAL 0.6 seconds before contact was lost. The business accepts losing at most a few seconds of writes but no double-spending. Write the steps of the failover.',
        assumptions: [
          'The service writes about 400 transactions per second.',
          'The infrastructure can power off a host or remove it from the network.',
        ],
        steps: [
          {
            text: 'Estimate what is at stake before acting: if the primary died at 09:14, about 400 × 0.6 ≈ 240 acknowledged transactions may be missing on the standby. If it is only cut off and still running, anything it commits until it is fenced is missing too.',
            why: 'The decision to promote is a trade between downtime and loss; the number makes it concrete and is needed later for reconciliation.',
          },
          {
            text: 'Fence the old primary first: power off or isolate its host, and confirm it no longer accepts connections.',
            why: 'For a ledger, two writable primaries are worse than a few minutes of downtime: both could accept a withdrawal from the same account.',
            learnerCompletes: true,
          },
          {
            text: 'Promote the standby with `pg_promote()` and check `pg_is_in_recovery()` is false. Then move the service endpoint and let pools reconnect.',
            why: 'Clients are redirected only after the old primary cannot accept writes, so nothing is written to two places.',
            code: { language: 'sql', code: 'SELECT pg_promote(wait => true);\nSELECT pg_is_in_recovery();  -- false' },
          },
          {
            text: 'Reconcile: compare the ledger with upstream records (payment provider, message logs) for the window before 09:14, and replay or flag missing transactions.',
            why: 'Lost commits are not visible in the database you now use; they must be found from outside it.',
          },
          {
            text: 'Later, extract the old primary\'s extra transactions, then rebuild it with `pg_rewind` (if `wal_log_hints` or checksums were on) or a base backup as a standby of the new primary.',
            why: 'It is on the old timeline and cannot simply follow the new one.',
          },
        ],
        result:
          'Downtime of a few minutes, a loss window of at least about 240 transactions plus whatever the old primary accepted before fencing, reconciled from upstream records and from the old primary, and no period with two writable primaries.',
        incorrectApproach: {
          approach: 'Promote the standby at once and switch DNS, then investigate the old primary.',
          whyItFails:
            'If the old primary was only cut off from monitoring, clients that can still reach it keep writing there through open connections and cached DNS. The histories diverge, and a ledger can end up with conflicting balances that no automatic process can merge.',
        },
      },
      {
        id: 'recall-rpo',
        type: 'recall',
        title: 'Check: acknowledged commits at risk',
        item: { kind: 'question', id: 'databases-ops-011' },
      },
      {
        id: 'apply-promotion',
        type: 'application',
        title: 'Application: a partition and a promotion',
        item: { kind: 'question', id: 'databases-ops-010' },
      },
      {
        id: 'transfer-kafka',
        type: 'transfer',
        title: 'Transfer: a failed Kafka leader rejoining',
        item: { kind: 'question', id: 'kafka-replication-002' },
        shift:
          'The system is now a Kafka partition rather than a database: work out how the returning leader\u2019s divergent records are detected and discarded, the counterpart of a new timeline and pg_rewind.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Promotion replays what the standby received and starts a new timeline; with asynchronous replication, acknowledged commits can be lost.',
          'RPO is the worst receive lag; commits at risk are roughly write rate times that lag. synchronous_commit = on protects nothing unless a synchronous standby is named.',
          'Fence the old primary before redirecting clients; DNS is not fencing.',
          'Clients must reconnect and retry idempotently; in-flight transactions have unknown outcomes.',
          'The old primary rejoins only after its extra transactions are extracted and it is rewound (if prepared for pg_rewind) or rebuilt.',
        ],
      },
    ],
    completion: { attempt: ['recall-rpo', 'apply-promotion', 'transfer-kafka'] },
    resources: [{ kind: 'incident', id: 'incident-stale-reads-after-failover' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'bb2401f116a2a59a',
      limitations:
        "Reviewed earlier (2026-12-11); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
])
