import { code, defineIncident } from '@/content/define'

/**
 * Part 7B (P7B.5, Wave 2): acknowledged writes lost when a lagging asynchronous standby is
 * promoted after a host failure, then a split brain when the unfenced old primary comes back.
 * Mechanism observed on PostgreSQL 17.2: the Part 7.0 run (docs/verification/part7/failover.sh,
 * failover-and-fk.md) and a re-run with WAL positions, timeline history, pg_waldump, a forensic
 * copy, pg_rewind --dry-run and a synchronous-commit wait
 * (docs/verification/part7b/incidents/stale-reads-after-failover/failover_lsn.sh).
 * Related numbers come from
 * docs/verification/part7b/incidents/incident-stale-reads-after-failover-consistency.py.
 * Study links: lessons databases-failover-and-promotion and databases-backup-and-pitr; the
 * fencing material of incident-lease-expiry-stale-writer, for contrast.
 */
export default defineIncident({
  id: 'incident-stale-reads-after-failover',
  rev: 1,
  title: 'Resolved tickets reopen and replies vanish after a night-time database failover',
  module: 'databases',
  subtopic: 'internals-operations',
  difficulty: 'expert',
  tags: ['postgresql', 'replication', 'failover', 'split-brain', 'fencing', 'data-recovery', 'rpo-rto'],

  alert:
    '**Escalation in #support-escalations, 04:35 UTC:** 41 customer reports since 03:24, from 23 tenants. Tickets they resolved show as open again, replies and internal notes they saved are gone, a few tickets they created cannot be found, and three customers say emails they sent to support never became tickets. The 03:14 page about database host `db-host-a` was closed at 03:20 as "automatic failover, no customer impact".',

  context: {
    summary:
      'The company in this exercise runs a fictional multi-tenant helpdesk service: support teams of about 2,400 customer companies (tenants) use it to answer their own customers. Everything lives in `helpdesk-db` (PostgreSQL 17.2): tickets, replies, internal notes, assignments and SLA targets.\n\n- **pg-a** on host `db-host-a` in site 1 is the primary. **pg-b** in site 2 is the high-availability standby and **pg-c**, also in site 2, is a read replica for search and reports. Both stream WAL directly from pg-a, asynchronously.\n- **dbwatch**, an in-house failover script, checks pg-a every 5 s. After 6 failed checks it promotes the standby with the highest received WAL position and points the PgBouncer write pool at it.\n- **ticket-api** (12 pods) serves the agent console and the customer portal through PgBouncer, with a response cache in Redis.\n- **email-ingest** turns inbound support emails into tickets and replies. It connects to the database directly, not through PgBouncer.\n- **sla-recompute** runs every night at 03:00 and rewrites SLA targets for open tickets.\n\nNothing has been deployed in the last 48 hours.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Agents and their customers', pos: [0, 120] },
        { id: 'api', kind: 'service', label: 'ticket-api', instances: 12, pos: [220, 120] },
        { id: 'cache', kind: 'redis', label: 'response cache (Redis)', pos: [220, 280] },
        { id: 'bouncer', kind: 'load-balancer', label: 'PgBouncer (write pool, read pool)', pos: [440, 120] },
        { id: 'pga', kind: 'sql-db', label: 'pg-a primary (site 1)', pos: [680, 40] },
        { id: 'pgb', kind: 'replica', label: 'pg-b standby (site 2)', pos: [920, 40] },
        { id: 'pgc', kind: 'replica', label: 'pg-c read replica (site 2)', pos: [920, 200] },
        { id: 'email', kind: 'worker', label: 'email-ingest', instances: 2, pos: [440, 300] },
        { id: 'job', kind: 'worker', label: 'sla-recompute (nightly)', pos: [680, 300] },
        { id: 'dbwatch', kind: 'monitoring', label: 'dbwatch (failover script)', pos: [680, 200] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'api', kind: 'sync' },
        { id: 'e2', from: 'api', to: 'cache', kind: 'cache', label: 'ticket views, TTL 300 s' },
        { id: 'e3', from: 'api', to: 'bouncer', kind: 'sync' },
        { id: 'e4', from: 'bouncer', to: 'pga', kind: 'sync', label: 'write pool' },
        { id: 'e5', from: 'bouncer', to: 'pgc', kind: 'sync', label: 'read pool: search, reports' },
        { id: 'e6', from: 'pga', to: 'pgb', kind: 'replication', label: 'async' },
        { id: 'e7', from: 'pga', to: 'pgc', kind: 'replication', label: 'async' },
        { id: 'e8', from: 'email', to: 'pga', kind: 'sync', label: 'direct connection' },
        { id: 'e9', from: 'job', to: 'pga', kind: 'sync' },
        { id: 'e10', from: 'dbwatch', to: 'pga', kind: 'observes' },
        { id: 'e11', from: 'dbwatch', to: 'pgb', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '03:00', text: 'The nightly sla-recompute run starts.' },
    { at: '03:14', text: 'Page: db-host-a unreachable. dbwatch promotes pg-b; writes succeed again at 03:14:45.' },
    { at: '03:20', text: 'The on-call engineer closes the page: "automatic failover, no customer impact".' },
    { at: '03:21', text: 'The on-call engineer points pg-c at pg-b, as the runbook says.' },
    { at: '03:24', text: 'First customer report of a resolved ticket showing as open.' },
    { at: '04:35', text: 'Support escalates 41 reports from 23 tenants.' },
    { at: '04:40', text: 'The incident commander asks for a diagnosis and a recovery plan.' },
  ],

  evidence: [
    {
      category: 'resources',
      caption:
        'Customer reports received by support since 03:24, by quarter hour and by what the customer describes, read at 04:40. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'support-reports',
        kind: 'table',
        title: 'Customer reports, 03:15 to 04:35',
        columns: [
          'From',
          'Resolved ticket open again',
          'Reply or note gone',
          'Created ticket missing',
          'Email never became a ticket',
          'Total',
        ],
        rows: [
          ['03:15', 3, 1, 0, 0, 4],
          ['03:30', 5, 3, 1, 0, 9],
          ['03:45', 4, 4, 2, 0, 10],
          ['04:00', 3, 3, 1, 1, 8],
          ['04:15', 3, 2, 1, 1, 7],
          ['04:30', 1, 1, 0, 1, 3],
        ],
        caption: 'Total 41 reports from 23 tenants. The 04:30 row covers 04:30 to 04:35.',
      },
    },
    {
      category: 'resources',
      caption:
        'The operations status board at 04:40, last edited by the on-call engineer at 03:20. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'status-0440',
        kind: 'table',
        title: 'Status board, helpdesk platform',
        columns: ['Component', 'State', 'Normal'],
        rows: [
          ['helpdesk-db primary', 'pg-b, since the failover at 03:14:36', 'pg-a'],
          ['dbwatch', 'failover complete; cluster healthy: 1 primary, 1 replica', '1 primary, 2 replicas'],
          ['db-host-a (pg-a)', 'down since 03:14:07; hardware case opened with the vendor', 'up'],
          ['pg-c replay lag', '0.3 s', 'below 1 s'],
          ['ticket-api', '0.1% errors, p95 138 ms', 'below 0.5%, p95 below 200 ms'],
          ['ticket-api response cache', 'hit ratio 71%', '65 to 75%'],
          ['email-ingest', 'running, 5.0 emails per minute, 0 errors', 'same'],
          ['sla-recompute', 'aborted at 03:14:37 (connection lost); next run tomorrow 03:00', 'completes about 03:40'],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Seven of the reported tickets: what the user did, when ticket-api acknowledged it, and what the primary (pg-b) holds now, at 04:42. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'reported-tickets',
        kind: 'table',
        title: 'Reported tickets against the request log and pg-b',
        command:
          '-- request log: HTTP 2xx for the action; pg-b: SELECT status, updated_at FROM tickets WHERE id = $1 (and replies by id)',
        columns: [
          'Ticket',
          'What the user did',
          'Acknowledged (HTTP 200)',
          'Acknowledged by',
          'On pg-b now',
          'updated_at on pg-b',
        ],
        rows: [
          ['#4,790,118', 'resolved it', '03:13:58.412', 'pg-a', 'open', '03:02:11'],
          ['#4,811,902', 'added an agent reply', '03:13:51.006', 'pg-a', 'reply absent', '03:11:40'],
          ['#4,806,377', 'resolved it', '03:14:03.917', 'pg-a', 'open', '02:57:23'],
          ['#4,812,212', 'created it in the portal', '03:13:55.204', 'pg-a', 'no ticket with this number', 'n/a'],
          ['#4,809,515', 'raised priority to P1', '03:14:06.233', 'pg-a', 'P3', '03:10:05'],
          [
            '#4,812,560',
            'created at 03:31, replied at 04:12',
            '04:12:09.551',
            'pg-b',
            'present, with the reply',
            '04:12:09',
          ],
          [
            '#4,812,288',
            'customer emailed support at 04:21:37 and got an auto-reply with this number',
            '04:21:38 (auto-reply sent)',
            'email-ingest',
            'a different tenant’s ticket, created 03:17:13',
            '03:52:30',
          ],
        ],
        caption:
          'Promotion of pg-b completed at 03:14:36; writes through PgBouncer succeeded again from 03:14:45. Ticket numbers come from one sequence shared by all tenants.',
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Timeline history and promotion log of pg-b, read at 04:43. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident); the format of the history file and the log lines is the one PostgreSQL 17.2 printed in a local run.',
      exhibit: {
        id: 'timeline-history',
        kind: 'code',
        language: 'plaintext',
        title: 'pg-b: timeline history, recovery end and server log',
        code: code`
          $ psql -h pg-b -Atc "select pg_read_file('pg_wal/00000002.history')"
          1	1C4/9D3E2A10	no recovery target specified

          $ psql -h pg-b -Atc "select timeline_id from pg_control_checkpoint()"
          2

          # pg-b server log (log_line_prefix '%m '), 03:14:34 to 03:14:36
          03:14:34.262 UTC LOG:  received promote request
          03:14:34.271 UTC LOG:  redo done at 1C4/9D3E29A8 system usage: CPU: user: 412.08 s, system: 198.51 s, elapsed: 7604122.70 s
          03:14:34.271 UTC LOG:  last completed transaction was at log time 2026-12-12 03:13:44.580117+00
          03:14:35.903 UTC LOG:  selected new timeline ID: 2
          03:14:36.002 UTC LOG:  archive recovery complete
          03:14:36.017 UTC LOG:  database system is ready to accept connections
        `,
      },
    },
    {
      category: 'db-metrics',
      caption:
        'State of pg-a, queried read-only at 04:45 through its own address (it is not in any PgBouncer pool). Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'pg-a-status',
        kind: 'code',
        language: 'plaintext',
        title: 'pg-a at 04:45',
        code: code`
          $ psql -h pg-a -Atc "select pg_is_in_recovery(), (select timeline_id from pg_control_checkpoint()), pg_postmaster_start_time()"
          f|1|2026-12-12 03:52:40.318+00

          $ psql -h pg-a -c "select application_name, client_addr, count(*) from pg_stat_activity where backend_type = 'client backend' group by 1, 2"
           application_name | client_addr | count
          ------------------+-------------+-------
           email-ingest     | 10.20.4.17  |     4
           email-ingest     | 10.20.4.18  |     4
           psql             | 10.20.9.3   |     1

          $ psql -h pg-a -Atc "select count(*), min(created_at), max(created_at) from inbound_emails where created_at > '2026-12-12 03:52:40+00'"
          187|2026-12-12 03:53:21+00|2026-12-12 04:44:52+00

          $ psql -h pg-a -Atc "select count(*) filter (where created_ticket), count(*) filter (where not created_ticket) from inbound_emails where created_at > '2026-12-12 03:52:40+00'"
          75|112

          $ psql -h pg-a -Atc "select min(id), max(id) from tickets where created_at > '2026-12-12 03:52:40+00'"
          4812241|4812315

          # db-host-a system journal
          03:49:12  kernel: Linux version 6.1.0-28-amd64 ... (boot after BMC watchdog reset)
          03:52:31  postgresql@17-main: database system was interrupted; last known up at 2026-12-12 03:12:58 UTC
          03:52:31  postgresql@17-main: database system was not properly shut down; automatic recovery in progress
          03:52:40  postgresql@17-main: database system is ready to accept connections
        `,
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Commit records in pg-a’s WAL after the switch point, read with pg_waldump from a read-only filesystem snapshot of pg-a’s volume taken at 04:45. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident); the record format is the one pg_waldump 17.2 printed in a local run.',
      exhibit: {
        id: 'wal-after-switch',
        kind: 'code',
        language: 'plaintext',
        title: 'pg_waldump on the snapshot of pg-a, timeline 1',
        code: code`
          $ pg_waldump -p /snap/pga/pg_wal --timeline=1 -s 1C4/9D3E2A10 -e 1C4/BFF83D70 -r Transaction | head -1
          rmgr: Transaction len (rec/tot):     34/    34, tx:  918734211, lsn: 1C4/9D3E5B40, prev 1C4/9D3E5AF8, desc: COMMIT 2026-12-12 03:13:44.604331 UTC
          $ ... | tail -1
          rmgr: Transaction len (rec/tot):     34/    34, tx:  918735163, lsn: 1C4/BFF83CD8, prev 1C4/BFF83C90, desc: COMMIT 2026-12-12 03:14:06.981207 UTC
          $ ... | grep -c COMMIT
          930
          # of these, sla-recompute batches (xids recorded in the job log): 11

          # 1C4/BFF83D70 is the end of WAL before the crash: crash recovery at 03:52:31 stopped there
          $ psql -Atc "select pg_wal_lsn_diff('1C4/BFF83D70', '1C4/9D3E2A10')"
          582620000

          # after the restart at 03:52:40 pg-a went on writing timeline 1
          $ pg_waldump -p /snap/pga/pg_wal --timeline=1 -s 1C4/BFF83D70 -r Transaction | grep -c COMMIT
          187
        `,
      },
    },
    {
      category: 'logs',
      caption:
        'dbwatch log, 03:14:09 to 03:52:42 (excerpt). Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'dbwatch-log',
        kind: 'logs',
        source: 'application',
        title: 'dbwatch',
        entries: [
          {
            at: '03:14:09.112',
            service: 'dbwatch',
            level: 'WARN',
            message: 'health check pg-a failed (connect timeout 2 s) 1/6',
          },
          {
            at: '03:14:34.118',
            service: 'dbwatch',
            level: 'ERROR',
            message: 'health check pg-a failed 6/6; primary declared failed',
          },
          {
            at: '03:14:34.240',
            service: 'dbwatch',
            level: 'INFO',
            message:
              'candidates: pg-b receive_lsn=1C4/9D3E2A10 replay_lsn=1C4/9D3E2A10 last_replay=03:13:44.580; pg-c receive_lsn=1C4/91ADF590 replay_lsn=1C4/91ADF590 last_replay=03:13:37.118',
          },
          { at: '03:14:34.241', service: 'dbwatch', level: 'INFO', message: 'selected pg-b (highest receive_lsn)' },
          {
            at: '03:14:34.242',
            service: 'dbwatch',
            level: 'INFO',
            message: 'fence step skipped: fence_command not configured',
          },
          { at: '03:14:34.250', service: 'dbwatch', level: 'INFO', message: 'pg_promote() on pg-b' },
          { at: '03:14:36.031', service: 'dbwatch', level: 'INFO', message: 'pg-b promoted: pg_is_in_recovery=false' },
          {
            at: '03:14:44.803',
            service: 'dbwatch',
            level: 'INFO',
            message: 'pgbouncer write pool -> pg-b; RELOAD ok',
          },
          {
            at: '03:14:45.010',
            service: 'dbwatch',
            level: 'INFO',
            message: 'write probe through pgbouncer ok; failover complete in 37.9 s',
          },
          {
            at: '03:52:41.507',
            service: 'dbwatch',
            level: 'INFO',
            message: 'pg-a reachable again: pg_is_in_recovery=false; not a pool member, ignoring',
          },
        ],
      },
    },
    {
      category: 'config',
      caption:
        'High-availability settings, connection strings and the recovery objectives of helpdesk-db (excerpts), with network figures from the last capacity test. Exhibit data: illustrative, except the figures, which are synthetic but consistent (see the consistency script of this incident).',
      exhibit: {
        id: 'ha-config',
        kind: 'code',
        language: 'yaml',
        title: 'dbwatch.yaml, postgresql.conf, email-ingest and the service tier sheet',
        code: code`
          # dbwatch.yaml
          check_interval: 5s
          failures_before_promote: 6
          candidate_selection: highest_receive_lsn
          max_lag_for_promotion: none          # promote whatever the lag
          fence_command: ""                    # TODO since 2025: IPMI power-off of the old host
          pgbouncer_pools: [write]

          # postgresql.conf on pg-a, pg-b, pg-c (identical)
          synchronous_commit = on
          synchronous_standby_names = ''
          wal_log_hints = on
          archive_mode = off
          # systemd on every database host: postgresql@17-main.service enabled (starts at boot)

          # email-ingest, environment
          DATABASE_URL=postgresql://ingest@pg-a,pg-b/helpdesk?target_session_attrs=read-write
          POOL_SIZE=4                  # per instance; 2 instances, 8 connections in all
          POOL_MAX_LIFETIME=30m

          # Prometheus alert (replication)
          alert: ReplicationLagHigh   expr: pg_stat_replication_write_lag_seconds > 30   for: 1m

          # Service tier sheet, helpdesk-db (tier 1)
          RPO: 5 s     RTO: 5 min
          inter-site link: about 20 MB/s sustained to pg-b, 18 MB/s to pg-c; round trip p50 3.6 ms
          commit latency on pg-a (local WAL flush): p50 0.9 ms
          standby WAL flush (pg-b, pg-c): p50 0.4 ms
          ticket update request: 3 commits on average; ticket-api p95 138 ms
        `,
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Replication lag of the standby pg-b, 03:00 to 03:14, as the exporter on pg-a reported it. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'lag-series',
        kind: 'series',
        title: 'pg-b write lag',
        xLabel: 'minutes after 03:00',
        unit: 's',
        measure: 'gauge',
        description:
          '`write_lag` of pg-b in `pg_stat_replication` on pg-a, sampled every 15 s: the time between pg-a flushing recent WAL and pg-b reporting it written. No sample exists after 03:14:00, because pg-a stopped answering.',
        series: [
          {
            name: 'pg-b write lag',
            points: [
              [0, 0.2],
              [6, 0.2],
              [12, 0.2],
              [12.5, 0.2],
              [12.75, 3.5],
              [13, 6.9],
              [13.25, 10.4],
              [13.5, 13.9],
              [13.75, 17.3],
              [14, 20.8],
            ],
          },
        ],
        thresholds: [{ y: 30, label: 'ReplicationLagHigh (30 s for 1 min)' }],
        markers: [
          { x: 12.5, label: 'sla-recompute phase 2', kind: 'event' },
          { x: 14, label: 'last sample; db-host-a down at 03:14:07', kind: 'alert' },
        ],
      },
    },
    {
      category: 'logs',
      caption:
        'sla-recompute log of the 03:00 run, with WAL generation on pg-a from the exporter. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'sla-job-log',
        kind: 'logs',
        source: 'application',
        title: 'sla-recompute, 03:00 run',
        entries: [
          {
            at: '03:00:00.004',
            service: 'sla-recompute',
            level: 'INFO',
            message: 'run started; phase 1: scan calendars and policies',
          },
          {
            at: '03:12:29.998',
            service: 'sla-recompute',
            level: 'INFO',
            message:
              'phase 2: rewrite sla_targets for 1,912,440 open tickets, batches of 5,000, one commit per batch (every 2 s)',
          },
          {
            at: '03:13:30.000',
            service: 'sla-recompute',
            level: 'INFO',
            message: 'progress 150,000 rows; pg-a WAL generation 26.0 MB/s (before phase 2: 3.1 MB/s)',
          },
          {
            at: '03:14:37.240',
            service: 'sla-recompute',
            level: 'ERROR',
            message:
              'connection to pg-a lost (no response for 30 s) after 48 committed batches (240,000 rows); run aborted',
          },
        ],
      },
    },
    {
      category: 'traces',
      caption:
        'ticket-api request log for ticket #4,790,118, and its response headers now. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'cache-headers',
        kind: 'code',
        language: 'plaintext',
        title: 'Response cache: request log and headers',
        code: code`
          # ticket-api request log, ticket #4,790,118 (tenant northwind-it); db = node that served the query
          03:13:58.412  PATCH /tickets/4790118 {"status":"resolved"}  200  db=pg-a
          03:14:01.007  GET /tickets/4790118  200  x-cache=MISS          db=pg-a  status=resolved
          03:16:40.215  GET /tickets/4790118  200  x-cache=HIT  age=159             status=resolved
          03:18:59.870  GET /tickets/4790118  200  x-cache=HIT  age=298             status=resolved
          03:19:03.114  GET /tickets/4790118  200  x-cache=MISS          db=pg-b  status=open

          # now
          $ curl -sI https://api.helpdesk.example/tickets/4790118 -H "Authorization: Bearer <agent token>"
          HTTP/2 200
          cache-control: private, max-age=300
          age: 0
          x-cache: MISS
          x-db-node: pg-b
          etag: "t4790118-v6"

          # cache settings: ticket views cached for 300 s (60 s until ticket-api 14.2.0); no invalidation on failover
        `,
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Replay lag of the read replica pg-c, 03:00 to 04:40. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'replica-c-lag',
        kind: 'series',
        title: 'pg-c replay lag',
        xLabel: 'minutes after 03:00',
        unit: 's',
        measure: 'gauge',
        description:
          '`now() - pg_last_xact_replay_timestamp()` on pg-c, sampled every 15 s. It keeps growing while pg-c replays nothing, whatever the reason.',
        series: [
          {
            name: 'pg-c replay lag',
            points: [
              [0, 0.3],
              [12.5, 0.3],
              [13, 9.3],
              [13.5, 18.5],
              [14, 27.7],
              [15, 82.9],
              [18, 262.9],
              [21.5, 472.9],
              [22.17, 0.4],
              [30, 0.3],
              [100, 0.3],
            ],
          },
        ],
        markers: [
          { x: 14.12, label: 'db-host-a down', kind: 'alert' },
          { x: 21.5, label: 'pg-c pointed at pg-b', kind: 'config' },
        ],
      },
    },
    {
      category: 'config',
      caption:
        'Read routing of ticket-api and where the requests for the 41 reported tickets were served, with the state of pg-c at 04:41. Exhibit data: illustrative routing; counts and positions synthetic but consistent (see the consistency script of this incident).',
      exhibit: {
        id: 'read-router',
        kind: 'code',
        language: 'plaintext',
        title: 'ticket-api routing.yaml, router log summary and pg-c',
        code: code`
          # ticket-api routing.yaml
          ticket_detail: write-pool      # read-your-writes
          ticket_list:   write-pool
          search:        read-pool       # pg-c
          reports:       read-pool       # pg-c

          # router log, requests about the 41 reported tickets, 03:24 to 04:40
          requests 1,318   served by pg-b 1,301   served by pg-c 17 (search result pages)

          $ psql -h pg-c -Atc "select pg_is_in_recovery(), pg_last_wal_replay_lsn(), received_tli from pg_stat_wal_receiver"
          t|1C8/597349B0|2
        `,
      },
    },
    {
      category: 'logs',
      caption:
        'Automation rule executions on the 19 tickets reported as reopened, 03:00 to 04:40, from the automation audit table. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'automation-audit',
        kind: 'table',
        title: 'Automation audit for the 19 reopened tickets',
        columns: [
          'Rule',
          'Executions on these tickets',
          'Executions on all tickets, 03:00 to 04:40',
          'Normal per 100 minutes',
        ],
        rows: [
          ['Reopen when the customer replies', 0, 361, '320 to 400'],
          ['Auto-close after 7 days resolved', 0, 1204, '1,100 to 1,300'],
          ['Escalate on SLA breach', 0, 88, '60 to 110'],
        ],
        caption: 'The audit records every status change a rule makes, with the rule id.',
      },
    },
    {
      category: 'resources',
      caption: 'Hardware event log of db-host-a from its BMC, read at 04:44. Exhibit data: illustrative.',
      exhibit: {
        id: 'host-sel',
        kind: 'code',
        language: 'plaintext',
        title: 'db-host-a: BMC system event log',
        code: code`
          03:14:06  Memory     Uncorrectable ECC error, DIMM B4               Asserted
          03:14:06  Processor  CPU 1 machine check exception                  Asserted
          03:14:06  OS         System halted
          03:49:10  Watchdog   Hard reset (OS watchdog timeout)               Asserted
          03:49:11  Memory     DIMM B4 disabled by firmware (memory mapped out)
          03:49:12  Power      Power on (restore policy: always on)
        `,
      },
    },
    {
      category: 'deploys',
      caption:
        'Changes in the last ten weeks to the database tier, ticket-api and the nightly jobs. Exhibit data: illustrative.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          {
            at: '71 days ago',
            service: 'helpdesk-db',
            version: 'pg-c added; dbwatch 2.0',
            summary: 'Read replica for search and reports; dbwatch promotes the standby with the highest received LSN',
          },
          {
            at: '19 days ago',
            service: 'sla-recompute',
            version: '3.0',
            summary: 'Phase 2 rewrites the SLA targets of every open ticket instead of only the changed ones',
          },
          {
            at: '6 days ago',
            service: 'ticket-api',
            version: '14.2.0',
            summary: 'Response cache TTL for ticket views 60 s to 300 s, to cut database reads',
          },
          { at: 'last 48 hours', service: 'all', version: 'none', summary: 'No deployments or configuration changes' },
        ],
      },
    },
    {
      category: 'code',
      caption:
        'The same failover on two PostgreSQL servers, one primary and one asynchronous standby on a private Docker network: the network is cut, three changes are committed on the primary, and the standby is promoted. Exhibit data: observed in local runs (PostgreSQL 17.2, Docker image postgres:17; the Part 7.0 run and a Part 7B re-run with WAL positions); excerpts.',
      exhibit: {
        id: 'local-repro',
        kind: 'code',
        language: 'plaintext',
        title: 'Local reproduction on PostgreSQL 17.2 (excerpts)',
        code: code`
          ## Part 7.0 run (docs/verification/part7/failover-and-fk.md)
          pg_stat_replication: state = streaming, sync_state = async; synchronous_standby_names empty
          primary reports commit of id 3: 1
          new primary after pg_promote(): rows 1 and 2 only; row 3, acknowledged by the old primary, is absent
          both servers accept row 4: old primary 'written to the OLD primary after failover',
                                     new primary 'written to the NEW primary after failover'
          old primary timeline 1, new primary timeline 2

          ## Part 7B re-run (stale-reads-after-failover/failover_lsn.out.txt)
          before the cut   standby receive 0/30001D0 replay 0/30001D0; tickets 101 open, 102 in progress
          cut, then        commit acknowledged: ticket 101 resolved / ticket 102 resolved / ticket 103 created
          old primary      pg_current_wal_lsn 0/3000420
          standby          receive 0/30001D0 replay 0/30001D0 (unchanged)
          promotion        LOG:  selected new timeline ID: 2
          00000002.history 1	0/30001D0	no recovery target specified
          new primary      101|open|printer on floor 3
                           102|in progress|VPN drops every hour
          old primary WAL after 0/30001D0 (pg_waldump --timeline=1 -r Transaction):
                           tx 744 lsn 0/03000238 COMMIT, tx 745 lsn 0/030002D0 COMMIT, tx 746 lsn 0/030003F8 COMMIT
          forensic copy    old primary data directory copied, started with --network none and
                           default_transaction_read_only=on: tickets 101 resolved, 102 resolved, 103 open
                           (any session can override default_transaction_read_only; for real forensics start the
                           copy in recovery, standby.signal with no upstream, and dump the window rows with their xids)
          pg_rewind --dry-run on the old primary:
                           servers diverged at WAL location 0/30001D0 on timeline 1
                           need to copy 52 MB (total source directory size is 77 MB)
          synchronous_standby_names = 'walreceiver', no standby connected:
                           the UPDATE waits (wait_event SyncRep); another session still reads the old value;
                           after pg_cancel_backend: WARNING:  canceling wait for synchronous replication due to user request
                           DETAIL:  The transaction has already committed locally, but might not have been replicated to the standby.
                           ticket 101 after the wait was cancelled: resolved
        `,
      },
    },
    {
      category: 'resources',
      caption:
        'Fencing, forensic extraction and reconciliation, 04:58 to 07:30. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-fence-recover',
        kind: 'table',
        title: 'Fence, extract, reconcile',
        columns: ['Time', 'Action or check', 'Result'],
        rows: [
          [
            '04:58',
            'pg-a powered off through the BMC; PostgreSQL unit disabled on db-host-a; pg-a removed from DATABASE_URL of email-ingest',
            'email-ingest writes only to pg-b; pg-a unreachable',
          ],
          ['04:58', 'Inbound emails stored only on pg-a, final', '252: 101 new tickets, 151 replies'],
          [
            '04:58',
            'email-ingest quarantines inbound mail that quotes a ticket number from #4,812,241 to #4,812,341 unless the tenant and the Message-ID thread both match',
            '0 replies attached by number; mail that passes is routed by its thread, never by the number; 42 held by 07:30 (29 replies to stranded tickets before their re-ingestion at 06:25, 4 after it without In-Reply-To, 9 replies to pg-b tickets in the range without In-Reply-To); each reviewed by the support duty lead within 2 hours, SLA clocks paused while held',
          ],
          [
            '05:05',
            'Disk images of pg-a copied; the copy started in recovery (standby.signal, no upstream) in an isolated network, so no session can write; window rows dumped with their xids',
            'timeline 1, end of WAL 1C4/BFF83D70 before the crash',
          ],
          [
            '05:40',
            'Window A: transactions after 1C4/9D3E2A10 up to the crash, compared row by row with timeline 2',
            '919 user transactions from 171 tenants (and 11 sla-recompute batches, left out)',
          ],
          [
            '06:10',
            'Window A, by outcome',
            '735 re-applied through ticket-api; 129 already redone by users; 55 conflicts sent to tenant admins',
          ],
          [
            '06:25',
            'Window B: the 252 emails, from 64 tenants (21 of them also in window A), re-ingested on pg-b by message id',
            '101 tickets created with new numbers; 151 replies attached by thread headers, not by ticket number',
          ],
          ['06:40', 'pg-a rebuilt as a standby of pg-b from a new base backup', 'streaming, timeline 2'],
          [
            '07:30',
            'Notices to the 214 affected tenants with their list of changes',
            'support reports about missing changes back to 0 per hour by 09:00',
          ],
        ],
        caption:
          'The 9 tickets created in window A (#4,812,208 to #4,812,216) were re-created under their old numbers, which pg-b never issued; the 101 tickets from window B were not, because pg-b had already given those numbers to other tickets.',
      },
    },
    {
      category: 'resources',
      caption:
        'State at 05:20 after pg-a was made the primary again at 05:06 because "it has the newest data". Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-failback',
        kind: 'table',
        title: 'After failing back to pg-a',
        columns: ['Measure', 'At 04:58', 'At 05:20'],
        rows: [
          ['Write pool points at', 'pg-b (timeline 2)', 'pg-a (timeline 1)'],
          ['Transactions committed on timeline 2 since 03:14:45 that users no longer see', 0, 'about 274,000'],
          ['Customer reports in the last 15 minutes', 6, 57],
          [
            'Tickets whose number now means a different ticket than an hour ago',
            'n/a',
            'every ticket created on pg-b after 03:14:45 above #4,812,240',
          ],
        ],
        caption: 'pg-b is still running and accepting connections from clients that cached its address.',
      },
    },
    {
      category: 'resources',
      caption:
        'State at 05:15 after pg-a was rewound with pg_rewind at 05:02 and attached as a standby of pg-b to restore redundancy. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-rewind',
        kind: 'table',
        title: 'After rewinding pg-a',
        columns: ['Measure', 'Value'],
        rows: [
          ['pg-a', 'standby of pg-b, timeline 2, streaming'],
          ['Window A transactions recoverable from pg-a', '0: pg_rewind copied the diverged blocks from pg-b'],
          [
            'Inbound emails stored only on pg-a',
            '0 recoverable: 252 emails lost, 101 customers hold ticket numbers that belong to other tenants',
          ],
          ['Other copy of window A', 'none: WAL archiving on pg-a was off; pg-b never received it'],
        ],
      },
    },
  ],

  initialEvidence: ['support-reports', 'status-0440'],
  budgetMinutes: 35,

  steps: [
    {
      id: 'reported-tickets',
      kind: 'other',
      label: 'Compare the reported tickets’ acknowledged write times with the promotion time and with what pg-b holds',
      costMinutes: 4,
      reveals: ['reported-tickets'],
      value: 'key',
      rationale:
        'Puts the evidence on one time axis. Every lost change was acknowledged by pg-a between 03:13:44 and 03:14:07, before the promotion at 03:14:36. The ticket created at 03:31 on pg-b is intact, and `updated_at` on pg-b predates each lost change. So the data is missing on the primary itself, not just served stale by some reader. The email row shows a second problem: a ticket number handed out after 03:52 that belongs to another tenant on pg-b.',
    },
    {
      id: 'timeline-history',
      kind: 'other',
      label: 'Read pg-b’s timeline history file and its log at promotion',
      costMinutes: 4,
      reveals: ['timeline-history'],
      value: 'key',
      rationale:
        'The history file says where timeline 2 forked: at 1C4/9D3E2A10. The recovery log says the last transaction pg-b replayed was committed at 03:13:44.580. Everything pg-a committed after that point exists only on pg-a. That is the boundary the investigation and the recovery both need.',
    },
    {
      id: 'wal-after-switch',
      kind: 'other',
      label: 'Count the commits in pg-a’s WAL after the switch point, on a read-only snapshot',
      costMinutes: 5,
      reveals: ['wal-after-switch'],
      value: 'key',
      rationale:
        'Quantifies the loss from records, not estimates: 930 commits between 03:13:44.604 and 03:14:06.981, 582,620,000 bytes of WAL that pg-b never received, so the RPO actually incurred is 22.4 s against a stated 5 s. It also shows 187 more commits on timeline 1 after pg-a restarted, which only make sense if pg-a is taking writes.',
    },
    {
      id: 'old-primary',
      kind: 'db-sessions',
      label: 'Check whether pg-a is running, in what role, and who is connected to it',
      costMinutes: 3,
      reveals: ['pg-a-status'],
      value: 'key',
      rationale:
        'Finds the second, still growing problem. pg-a came back at 03:52:40 after a watchdog reset, as a primary on timeline 1. email-ingest has all 8 of its connections on it and has stored 187 emails there that nobody on pg-b can see. Until pg-a is fenced, every minute adds about 5 more. The status board still says the host is down.',
    },
    {
      id: 'ha-config',
      kind: 'config',
      label: 'Read the failover, replication and connection settings and the recovery objectives',
      costMinutes: 3,
      reveals: ['ha-config'],
      value: 'supporting',
      rationale:
        'Explains every part of the mechanism: replication is asynchronous (`synchronous_standby_names` is empty), dbwatch promotes whatever the lag and has no fence command, PostgreSQL starts at boot, and email-ingest lists pg-a first with `target_session_attrs=read-write`, which any running primary satisfies. It also gives the stated RPO of 5 s, the 30 s lag alert, and the latency figures needed to judge synchronous replication.',
    },
    {
      id: 'dbwatch-log',
      kind: 'logs',
      label: 'Read the dbwatch log of the failover',
      costMinutes: 3,
      reveals: ['dbwatch-log'],
      value: 'supporting',
      substitutes: 'timeline-history',
      rationale:
        'Records the same boundary from the other side: at promotion, pg-b had received up to 1C4/9D3E2A10 and replayed up to 03:13:44.580. It also shows the fence step skipped and pg-a reported back at 03:52:41, logged at INFO and acted on by nobody. The failover took 37.9 s, well inside the 5 minute RTO.',
    },
    {
      id: 'lag-series',
      kind: 'metrics',
      label: 'Look at pg-b’s replication lag before the failure',
      costMinutes: 3,
      reveals: ['lag-series'],
      value: 'supporting',
      rationale:
        'Shows why pg-b was so far behind at that moment. Its lag was 0.2 s until 03:12:30 and then grew by about 3.5 s every 15 s, to 20.8 s at the last sample. That is above the 5 s RPO for more than a minute, and still under the 30 s alert.',
    },
    {
      id: 'sla-job',
      kind: 'logs',
      label: 'Read the sla-recompute log of the 03:00 run',
      costMinutes: 2,
      reveals: ['sla-job-log'],
      value: 'supporting',
      rationale:
        'Explains the lag. Phase 2 started at 03:12:30 and raised WAL generation from 3.1 to 26.0 MB/s, above the 20 MB/s the link carries to pg-b. The job did nothing wrong in itself; it made the standby fall behind just before the host failed.',
    },
    {
      id: 'cache-headers',
      kind: 'other',
      label: 'Check the response cache headers and request log for a reported ticket',
      costMinutes: 3,
      reveals: ['cache-headers'],
      value: 'supporting',
      rationale:
        'Explains the "it was resolved, then it reopened" pattern. A view computed by pg-a at 03:14:01 was served from cache until 03:19:01, and the next miss read pg-b and showed the ticket open. The cache delayed the moment users saw the loss; it did not cause it. Every entry from before the failure had expired by 03:19:07, and today’s response is a miss read from pg-b.',
    },
    {
      id: 'read-routing',
      kind: 'metrics',
      label: 'Check the read replica pg-c and the read routing',
      costMinutes: 3,
      reveals: ['replica-c-lag', 'read-router'],
      value: 'misleading',
      rationale:
        'pg-c’s lag climbed to 473 s right after the failover, which looks like the answer. It is the replica waiting for an upstream until it was pointed at pg-b at 03:21:30; it caught up 40 s later. Ticket views go to the write pool, 1,301 of 1,318 requests about the reported tickets were served by pg-b, and pg-c now replays timeline 2.',
    },
    {
      id: 'automation-audit',
      kind: 'logs',
      label: 'Check whether automation rules reopened the tickets',
      costMinutes: 2,
      reveals: ['automation-audit'],
      value: 'low',
      rationale:
        'A plausible cause of reopened tickets, quickly ruled out: no rule touched any of the 19 tickets, and the rules ran at their normal rates. It cannot explain vanished replies or missing tickets anyway.',
    },
    {
      id: 'host-sel',
      kind: 'other',
      label: 'Read the hardware event log of db-host-a',
      costMinutes: 2,
      reveals: ['host-sel'],
      value: 'low',
      rationale:
        'Confirms the trigger, an uncorrectable memory error, and adds one useful fact: the BMC watchdog reset and powered the host on again at 03:49. Why the host failed does not change what was lost or how to recover it.',
    },
    {
      id: 'deploys',
      kind: 'deploys',
      label: 'Review recent changes',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'low',
      rationale:
        'Nothing changed in 48 hours, so this is not a deployment incident. Two older changes matter as conditions: sla-recompute 3.0 made phase 2 much heavier, and ticket-api 14.2.0 raised the cache TTL to 300 s.',
    },
    {
      id: 'local-repro',
      kind: 'other',
      label: 'Compare with the local PostgreSQL 17.2 failover runs',
      costMinutes: 5,
      reveals: ['local-repro'],
      value: 'supporting',
      rationale:
        'Shows the mechanism on real servers. Commits acknowledged after the standby stopped receiving are absent after promotion, the history file names the fork point, and pg_waldump finds the lost commits on the old primary. Both servers accept writes if nobody fences the old one. pg_rewind reports the same divergence point and would overwrite the diverged data. Useful for the postmortem and the runbook; the production evidence already settles the diagnosis.',
    },
  ],

  hypotheses: [
    {
      id: 'async-promotion-loss',
      statement:
        'pg-a failed while pg-b lagged 22 s behind under asynchronous replication; promoting pg-b discarded every commit pg-a had acknowledged after 1C4/9D3E2A10.',
      verdict: 'root',
      why: 'The history file puts the fork at 1C4/9D3E2A10, and pg-b’s last replayed transaction was committed at 03:13:44.580. pg-a’s WAL holds 930 commits after that point, up to 03:14:06.981. Every lost change in the reports was acknowledged inside that window, and nothing written to pg-b after 03:14:45 is missing. `synchronous_standby_names` is empty, so `synchronous_commit = on` waited only for pg-a’s own disk.',
    },
    {
      id: 'unfenced-old-primary',
      statement:
        'Nothing fenced pg-a, so it came back as a primary after a watchdog reset and email-ingest has been writing to it since.',
      verdict: 'contributing',
      why: 'The fence step is not configured, the host powered itself on at 03:49 and PostgreSQL starts at boot, on timeline 1, read-write. email-ingest lists pg-a first with `target_session_attrs=read-write`, which pg-a satisfies, so each connection moved there as the pool recycled it. That is a second loss, separate from the promotion window and still growing: 187 emails at 04:45. For those emails it is an independent root cause: they would be missing even if the promotion had lost nothing. The ticket numbers it hands out collide with pg-b’s.',
    },
    {
      id: 'bulk-job-lag',
      statement:
        'The heavier sla-recompute phase pushed WAL generation above the replication link, so pg-b was far behind when the host failed.',
      verdict: 'contributing',
      why: 'WAL generation went from 3.1 to 26.0 MB/s at 03:12:30 against about 20 MB/s to pg-b, and the lag grew from 0.2 s to 22.4 s in 97 s. That decided how much was lost, not whether anything could be lost: asynchronous replication always has a window. The 30 s alert, six times the RPO, never fired.',
    },
    {
      id: 'response-cache',
      statement:
        'The 300 s response cache served views computed by pg-a before the failure, so users saw changes that were already gone.',
      verdict: 'contributing',
      why: 'The request log shows a ticket served as resolved from cache at 03:18:59 and as open from 03:19:03. That made the loss look like tickets reopening a few minutes later, and confused the report times. But every pre-failure entry expired by 03:19:07, and the reported tickets are wrong on pg-b itself. The cache moved when users noticed, not what was lost.',
    },
    {
      id: 'replica-routing',
      statement: 'A routing bug sends ticket reads to the lagging read replica pg-c, so users see old data.',
      verdict: 'wrong',
      why: 'Ticket detail and list views go to the write pool; 1,301 of the 1,318 requests about the reported tickets were served by pg-b, and the other 17 were search pages. pg-c’s lag spike was the 7 minutes before it was pointed at pg-b, and it has replayed timeline 2 with a lag of about 0.3 s since 03:22. A stale replica would also show the data later; these changes are absent on the primary.',
    },
    {
      id: 'automation-reopen',
      statement: 'An automation rule reopened resolved tickets.',
      verdict: 'wrong',
      why: 'The automation audit shows no execution on any of the 19 tickets, and normal rates overall. A rule cannot delete replies or tickets either.',
    },
    {
      id: 'hardware-corruption',
      statement: 'The memory error corrupted data, and the corrupted pages were replicated to pg-b.',
      verdict: 'wrong',
      why: 'The lost changes are not damaged values but older, consistent versions of each row, with `updated_at` from before the window. The newer versions are intact in pg-a’s WAL. pg-b simply never received them.',
    },
  ],

  mitigations: [
    {
      id: 'fence-extract-reconcile',
      text: 'Fence pg-a now (power off through the BMC, disable its PostgreSQL unit, remove it from every connection string), quarantine inbound mail that quotes a collided ticket number, copy its disks, extract the lost transactions from a copy started in recovery in an isolated network, compare them with timeline 2 and re-apply them through the application, then tell each affected tenant',
      effect: 'resolves',
      why: 'Stops the split brain first, because that loss grows every minute. Mail that quotes a number pg-a handed out is held unless tenant and Message-ID thread both match, and mail that passes is routed by its thread, not by the number, because pg-b has given those numbers to other tenants’ tickets. The quarantine has a cost: replies to the stranded tickets have no thread on pg-b until they are re-ingested at 06:25, and replies to pg-b’s own tickets in that range from mail clients that drop In-Reply-To fail the match too. Genuine customer replies wait, so the queue needs an owner (the support duty lead), a 2 hour review deadline, and SLA clocks paused while mail is held. Then it preserves the only copy of the lost writes before anything can overwrite it, and analyses it in recovery mode, where no session can write, unlike `default_transaction_read_only`, which any session can override. The recovery works from records: every transaction after the fork point, compared row by row with what users have done on timeline 2 since. Changes re-enter through the application, so validation, audit and notifications run as for any other change. Conflicts go to the people who own the data instead of being decided by a script.',
      consequence:
        'pg-a is off at 04:58 with 252 emails stranded on it. Its copy, started in recovery in an isolated network, yields 919 user transactions from 171 tenants in window A: 735 re-applied, 129 already redone by users, 55 conflicts for tenant admins. The 252 emails are re-ingested by message id, and the 101 new tickets get new numbers. pg-a is rebuilt as a standby from a fresh base backup at 06:40, and 214 tenants receive their lists at 07:30.',
      evidence: ['after-fence-recover'],
    },
    {
      id: 'fence-only',
      text: 'Fence pg-a and point email-ingest at pg-b only, and decide about the lost writes later',
      effect: 'reduces',
      why: 'Stops the growing part of the loss immediately and keeps pg-a’s disk intact for later. But nobody gets their changes back, the 214 tenants are not told which changes are missing, and every hour users redo some of them by hand, which makes the later reconciliation harder.',
      consequence:
        'email-ingest writes to pg-b from the next connection. The emails already on pg-a and the 919 window A transactions stay missing for users. Support reports keep arriving at about the same rate.',
    },
    {
      id: 'fail-back',
      text: 'Make pg-a the primary again, because it has the newest data',
      effect: 'harmful',
      why: 'pg-a has the newest data only for the 22 s before the crash and for its own emails. pg-b has every other change since 03:14:45: about 222,000 transactions by 04:45, and 41 more every second. Failing back throws those away and repeats the incident on a larger scale. Both servers stay writable, so the split brain continues in the other direction, and every ticket number above #4,812,240 changes its meaning a second time.',
      consequence:
        'From 05:06 the write pool points at pg-a. Everything users did on pg-b since 03:14:45 disappears from their screens, and reports jump from 6 to 57 in 15 minutes. pg-b keeps running and some clients keep writing to it.',
      evidence: ['after-failback'],
    },
    {
      id: 'rewind-rejoin',
      text: 'Run pg_rewind on pg-a now and attach it as a standby of pg-b, to restore redundancy',
      effect: 'harmful',
      why: 'pg_rewind makes the old primary match the new timeline by copying over every block that changed after the fork. That is exactly the data that exists nowhere else: the 919 window A transactions and the emails stranded on pg-a. Redundancy matters, but a new standby can be built from a base backup of pg-b. Lost writes cannot be rebuilt.',
      consequence:
        'pg-a streams from pg-b on timeline 2 by 05:15. The window A transactions and the 252 stranded emails are gone, and 101 customers hold ticket numbers that belong to other tenants’ tickets.',
      evidence: ['after-rewind'],
    },
    {
      id: 'copy-rows-over',
      text: 'Copy every row changed on pg-a after the fork over pg-b by primary key',
      effect: 'harmful',
      why: 'Overwrites newer changes users made on pg-b since 03:14:45, for example a ticket re-resolved with a different note, or a customer reply after the reopening. Copying the email tickets by id is worse: pg-b already gave those numbers to other tenants’ tickets, so the copy would replace them or attach one tenant’s emails to another tenant’s ticket.',
    },
    {
      id: 'purge-cache',
      text: 'Purge the ticket-api response cache',
      effect: 'neutral',
      why: 'Every entry from before the failure expired by 03:19:07. A purge now removes correct entries computed by pg-b and adds database load. It does not bring back anything that was lost.',
      consequence:
        'Cache hit ratio drops to near 0 and recovers within 5 minutes. The reported tickets look exactly as before.',
    },
    {
      id: 'reads-to-primary',
      text: 'Send search and report queries to the primary instead of pg-c',
      effect: 'neutral',
      why: 'pg-c is current on timeline 2. Moving its load onto the only writable server removes no stale data and takes headroom from the server the recovery needs.',
      consequence: 'pg-b CPU rises by about a fifth. The reported tickets look exactly as before.',
    },
  ],

  fixes: [
    {
      id: 'quorum-sync',
      text: 'Make acknowledged ticket writes survive the loss of a host: quorum synchronous replication (`ANY 1 (pg_b, pg_c)`) for user transactions, failover only to a standby that has every acknowledged commit, and the bulk job throttled below the link',
      quality: 'root',
      why: 'With a synchronous standby named, `synchronous_commit = on` returns only after a standby has flushed the commit, so a promotion that picks the most advanced standby loses no acknowledged write. The cost is one inter-site round trip per commit: about 3.6 ms plus the standby’s flush, roughly 12 ms on a 3-commit request against a 138 ms p95. For tickets customers rely on, that is cheap. `sla-recompute` can use `synchronous_commit = local`, because its rows can be recomputed. It must still be throttled: WAL is one stream, so user commits would otherwise wait behind its backlog.',
    },
    {
      id: 'fence-before-promote',
      text: 'Fence before promoting: dbwatch powers off the old primary through the BMC and confirms it, PostgreSQL does not start at boot on a database host, and no client lists more than the current primary',
      quality: 'defense',
      why: 'The PostgreSQL documentation calls this out: the old primary must not come back as a primary. `target_session_attrs=read-write` only checks that a server accepts writes, which an unfenced old primary does. Synchronous replication helps here too, because an isolated old primary cannot get acknowledgements. But a cancelled wait still leaves the commit on its disk and visible (the local run read ticket 101 as resolved right after the cancel), and if a primary with waiting commits restarts, those transactions are marked fully committed once it recovers. So it does not replace fencing.',
    },
    {
      id: 'promotion-guard',
      text: 'Refuse automatic promotion when the best standby is further behind than the RPO; page a human with the LSNs and the estimated loss',
      quality: 'defense',
      why: 'Turns an unbounded, silent loss into an explicit decision between downtime and data. It also covers periods when synchronous replication is degraded. The decision then uses a number: here, 582,620,000 bytes and 22.4 s of commits.',
    },
    {
      id: 'lag-alert-at-rpo',
      text: 'Alert on replication lag at the RPO, in bytes and seconds, and on more than one server reporting `pg_is_in_recovery() = false`',
      quality: 'defense',
      why: 'The 30 s alert was six times the RPO, so the window grew to 22 s without a signal. Two primaries is a condition dbwatch observed at 03:52:41 and logged at INFO. Either alert would have shortened detection by about an hour.',
    },
    {
      id: 'cache-invalidation',
      text: 'Invalidate the response cache on every write and on failover, and lower the TTL',
      quality: 'cosmetic',
      why: 'Users would see the loss at once instead of minutes later. That is clearer, but it protects no data.',
    },
    {
      id: 'auto-readd',
      text: 'Let dbwatch put the old primary back into the write pool automatically once it is healthy again',
      quality: 'harmful',
      why: 'Writes the split brain into the automation: two servers on different timelines both receiving writes, which can only be reconciled by hand.',
    },
  ],

  notesRubric: [
    {
      id: 'boundary',
      text: 'States the fork point (LSN and time) and shows that every lost change was acknowledged before it, by pg-a',
      weight: 3,
      level: 'must',
    },
    {
      id: 'rpo-incurred',
      text: 'Quantifies the loss from records (commits, bytes, seconds) and compares it with the stated RPO and RTO',
      weight: 3,
      level: 'must',
    },
    {
      id: 'separate-explanations',
      text: 'Separates lost writes from stale routing and caching with evidence: positions and timelines, write times against promotion, cache headers',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'split-brain',
      text: 'Finds the unfenced old primary taking writes and why `target_session_attrs=read-write` does not prevent it',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'preserve-before-repair',
      text: 'Fences and preserves pg-a before any rewind, rebuild or failback, and recovers in an isolated copy',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'sync-cost',
      text: 'Decides about synchronous replication with numbers: latency cost per request, what blocks when standbys are missing, and why the bulk job must be throttled',
      weight: 2,
      level: 'staff',
    },
  ],

  debrief: {
    narrative:
      'At 03:12:30 the nightly sla-recompute job began rewriting SLA targets for every open ticket. WAL generation on pg-a jumped from 3.1 to 26.0 MB/s, and the link to site 2 carries about 20 MB/s to pg-b. From that moment pg-b fell behind by roughly a quarter of a second every second. The lag alert, set at 30 s, did not fire.\n\nAt 03:14:06 a memory module in db-host-a failed and the host halted. pg-b had received WAL up to 1C4/9D3E2A10; the last transaction in it was committed at 03:13:44.580. On pg-a, 930 more transactions had committed after that point, and each client had been told it succeeded: replication was asynchronous, so `synchronous_commit = on` waited only for pg-a’s own disk.\n\ndbwatch did what it was built to do. After six failed checks it promoted the standby with the highest received position, skipped a fence step nobody had configured, and moved the write pool. Writes succeeded again at 03:14:45, 38 s after the failure, well inside the 5 minute RTO. pg-b started timeline 2 at the fork point, and 22.4 s of acknowledged changes were gone from the database everyone now used: resolutions, replies, priority changes, 9 new tickets. The response cache hid this for up to five minutes. Agents who looked again later saw their resolved tickets open and concluded that something was reopening them.\n\nAt 03:49 the host’s watchdog reset it, with the failed memory disabled, and powered it on. PostgreSQL started at boot, recovered to the end of its own WAL and opened read-write on timeline 1 at 03:52:40. Nothing told it about pg-b. email-ingest listed pg-a first and asked only for a server that accepts writes, so as its pool recycled connections over the next half hour, all of them moved to pg-a. Customers kept getting automatic replies with ticket numbers that pg-b had already given to other tenants’ tickets.\n\nThe failover met its RTO and missed its RPO by more than four times, and then the unfenced old primary created a second, growing loss. The trigger was hardware. The loss came from a replication mode that could not meet the stated RPO, a lag that nobody watched against it, and a failover that never fenced.',
    idealPath: ['reported-tickets', 'timeline-history', 'wal-after-switch', 'old-primary', 'ha-config'],
    alternativePaths: [
      {
        steps: ['reported-tickets', 'dbwatch-log', 'old-primary', 'wal-after-switch', 'ha-config'],
        note: 'The dbwatch log records the same fork point and last replayed time as the history file, and its 03:52:41 line leads straight to pg-a.',
      },
      {
        steps: ['cache-headers', 'reported-tickets', 'timeline-history', 'wal-after-switch', 'old-primary'],
        note: 'Starting from the cache: the headers show that the cache only delayed what users saw, which sends the investigation to the primary’s data and the fork point.',
      },
    ],
    prevention:
      '- Write down which data must survive the loss of a host, and choose the replication mode from that: asynchronous replication cannot meet a 5 s RPO under a burst, whatever the usual lag.\n- Fence before promoting, and make fencing confirmable: power off through the BMC, no PostgreSQL start at boot on database hosts, one current primary per connection string.\n- Never rewind, rebuild or fail back to an old primary before its post-fork transactions are extracted. Keep its disks and analyse a copy started in recovery (standby.signal, no upstream) in an isolated network, and dump the window rows with their xids.\n- Alert on lag at the RPO, in bytes and seconds, and on two servers reporting that they are not in recovery.\n- Throttle bulk jobs below replication capacity, and run them with `synchronous_commit = local` only where their data can be recomputed.\n- Invalidate response caches on failover, so that users and responders see the database as it is.\n- Study: the lessons databases-failover-and-promotion (promotion, lost commits, fencing) and databases-backup-and-pitr (timelines), and compare the storage-side fencing of incident-lease-expiry-stale-writer.',
    interviewAngle:
      'This incident tests whether you can tell lost data from stale reads under pressure. Weak answers chase the replica or the cache, purge things, or fail back to the old primary because it "has the newest data". Strong answers put every report on a time axis against the promotion, read the fork point from the timeline history, and count the lost commits in the old primary’s WAL. They notice that the old primary is running, fence it before touching anything else, and recover from an isolated copy through the application. They quantify the RPO incurred against the stated one and decide about synchronous replication with its latency cost. Staff-level candidates also explain why `target_session_attrs=read-write` is not fencing, why a bulk job must be throttled even with `synchronous_commit = local`, and how ticket numbers that collide across timelines make reconciliation a privacy problem.',
  },

  references: [
    {
      title: 'PostgreSQL 17 documentation: Failover',
      url: 'https://www.postgresql.org/docs/17/warm-standby-failover.html',
      kind: 'official',
      locator: '26.3: the old primary must not come back as a primary (STONITH)',
    },
    {
      title: 'PostgreSQL 17 documentation: Log-Shipping Standby Servers, Synchronous Replication',
      url: 'https://www.postgresql.org/docs/17/warm-standby.html#SYNCHRONOUS-REPLICATION',
      kind: 'official',
      locator: '26.2.8',
    },
    {
      title: 'PostgreSQL 17 documentation: Write Ahead Log settings (synchronous_commit)',
      url: 'https://www.postgresql.org/docs/17/runtime-config-wal.html#GUC-SYNCHRONOUS-COMMIT',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: Replication settings (synchronous_standby_names)',
      url: 'https://www.postgresql.org/docs/17/runtime-config-replication.html#GUC-SYNCHRONOUS-STANDBY-NAMES',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: pg_rewind',
      url: 'https://www.postgresql.org/docs/17/app-pgrewind.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: Recovery Control Functions',
      url: 'https://www.postgresql.org/docs/17/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL',
      kind: 'official',
      locator:
        'pg_is_in_recovery, pg_last_wal_receive_lsn, pg_last_wal_replay_lsn, pg_last_xact_replay_timestamp, pg_promote',
    },
    {
      title: 'PostgreSQL 17 documentation: Continuous Archiving and Point-in-Time Recovery, Timelines',
      url: 'https://www.postgresql.org/docs/17/continuous-archiving.html#BACKUP-TIMELINES',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: pg_waldump',
      url: 'https://www.postgresql.org/docs/17/pgwaldump.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: libpq connection parameters (target_session_attrs)',
      url: 'https://www.postgresql.org/docs/17/libpq-connect.html#LIBPQ-CONNECT-TARGET-SESSION-ATTRS',
      kind: 'official',
    },
    {
      title: 'RFC 9111: HTTP Caching (Age, Cache-Control)',
      url: 'https://www.rfc-editor.org/rfc/rfc9111',
      kind: 'spec',
    },
  ],

  lab: {
    startingHypotheses: [
      'The failover lost writes that the old primary had acknowledged.',
      'A routing bug sends reads to a replica that is behind.',
      'A cache with a long TTL serves old versions of tickets.',
      'An automation rule reopens resolved tickets.',
      'The memory failure corrupted data that was then replicated.',
      'The old primary is still taking some writes.',
    ],
    misleading: [
      {
        exhibit: 'status-0440',
        explanation:
          'The board says the failover is complete, the cluster healthy, pg-a down and email-ingest error-free. Each line was true when it was written at 03:20, or is true by its own measure. dbwatch counts only pool members, so it reports "1 primary, 1 replica" while a second primary runs. email-ingest has no errors because pg-a accepts its writes. The RTO was met. None of that says whether acknowledged data survived.',
      },
      {
        exhibit: 'replica-c-lag',
        explanation:
          'A lag of 473 s at 03:21, right when complaints began, makes stale routing look certain. The gauge measures time since pg-c last replayed anything, so it rose while pg-c had no upstream and fell to 0.4 s within 40 s of being pointed at pg-b. Ticket views do not read pg-c, and the lost changes are absent on the primary.',
      },
      {
        exhibit: 'cache-headers',
        explanation:
          'A cache HIT serving "resolved" at 03:18:59 and a MISS serving "open" at 03:19:03 look like a cache bug. The cache served the truth as pg-a had it before the crash. What changed at 03:19 was that the cache stopped hiding the loss.',
      },
      {
        exhibit: 'dbwatch-log',
        explanation:
          '"failover complete in 37.9 s" reads like success, and for the RTO it is. The two lines that matter are quieter: "fence step skipped" and "pg-a reachable again … ignoring".',
      },
    ],
    recovery: {
      signals:
        'Before anything else: pg-a unreachable by any client, its PostgreSQL unit disabled, and exactly one server reporting `pg_is_in_recovery() = false`. Before re-applying: the copy of pg-a confirms the fork at 1C4/9D3E2A10 and the end of window A at 1C4/BFF83D70, and the number of extracted user transactions matches the commit count less the job batches. After re-applying: every window A transaction accounted for as re-applied, already redone or sent to a tenant; every stranded email re-ingested once by message id; support reports about missing changes back to zero. Keep watching replication lag against the RPO and the count of writable servers while the fixes ship.',
      rootCause:
        'Fencing, extraction and re-application repair this incident; they change nothing about the next one. Replication is still asynchronous, so another host failure during a burst loses acknowledged writes again. dbwatch still has no fence command and still promotes whatever the lag. The lag alert is still at 30 s, and email-ingest still lists two hosts. Until quorum synchronous replication and fencing ship, the interim measures are: throttle sla-recompute below the link, set the lag alert at 5 s, and remove pg-a from every connection string by hand.',
    },
    rubric: {
      evidence: [
        {
          id: 'time-axis',
          text: 'Places the reported changes against the promotion time and shows they were acknowledged by pg-a before the fork',
          weight: 3,
          level: 'must',
        },
        {
          id: 'fork-and-count',
          text: 'Reads the fork point from the timeline history or dbwatch and counts the lost commits in pg-a’s WAL',
          weight: 3,
          level: 'must',
        },
        {
          id: 'find-second-primary',
          text: 'Checks pg-a directly instead of trusting the status board and finds it writable with email-ingest connected',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'rule-out-routing-cache',
          text: 'Rules out routing and limits the cache to a contributing role from their own evidence (router log, pg-c timeline, cache age and expiry)',
          weight: 2,
          level: 'senior',
        },
      ],
      reasoning: [
        {
          id: 'async-window',
          text: 'Explains why asynchronous replication loses acknowledged commits on promotion and why `synchronous_commit = on` did not help',
          weight: 3,
          level: 'must',
        },
        {
          id: 'rpo-rto',
          text: 'Computes the RPO incurred (22.4 s) and RTO (38 s) and compares them with the stated 5 s and 5 minutes',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'read-write-not-fencing',
          text: 'Explains why `target_session_attrs=read-write` and a pool change are not fencing',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'sync-tradeoff',
          text: 'Weighs synchronous replication: per-commit latency, quorum to avoid blocking on one standby, and the bulk job behind which commits would queue',
          weight: 2,
          level: 'staff',
        },
      ],
      recovery: [
        {
          id: 'fence-first',
          text: 'Fences pg-a before any other recovery step and confirms it',
          weight: 3,
          level: 'must',
        },
        {
          id: 'preserve-then-extract',
          text: 'Copies pg-a and extracts lost transactions from a copy started in recovery in an isolated network; rejects pg_rewind and failback until that is done',
          weight: 3,
          level: 'must',
        },
        {
          id: 'quarantine-collided-numbers',
          text: 'Quarantines inbound mail that quotes a ticket number pg-a issued after 03:52 unless the tenant and the Message-ID thread both match, so no reply lands on another tenant’s ticket',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reapply-through-app',
          text: 'Re-applies through the application with conflict detection against timeline 2, and re-keys colliding ticket numbers',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reconcile-with-users',
          text: 'Tells each affected tenant which of their changes were lost, restored or need their decision',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    postmortem: {
      contributing:
        '- Replication to both standbys was asynchronous (`synchronous_standby_names` empty) while the service tier promised an RPO of 5 s.\n- sla-recompute 3.0 made its second phase generate WAL at 26.0 MB/s, above the 20 MB/s the link carries to pg-b, so the standby fell 22.4 s behind within 97 s.\n- The lag alert was set at 30 s, six times the RPO.\n- dbwatch promoted regardless of lag and had no fence command. The host powered on again after a watchdog reset, and PostgreSQL started at boot as a primary.\n- email-ingest listed pg-a first with `target_session_attrs=read-write`, which any running primary satisfies.\n- The response cache, raised to 300 s six days earlier, delayed the moment users saw the loss, and nothing invalidated it on failover.',
      detection:
        'The failover was detected in 27 s and completed in 38 s. The data loss was not detected by any system. Customers noticed from 03:24, support escalated at 04:35, and the incident was opened at 04:40, about 86 minutes after the loss. The on-call engineer closed the page at 03:20 on the strength of a successful write probe. The return of pg-a at 03:52:41 was logged at INFO and alerted no one, so the split brain ran for 65 minutes before it was fenced. A lag alert at the RPO, an alert on two writable servers, and a failover report with the fork point and the estimated loss would each have shortened this.',
      actions:
        '- Quorum synchronous replication for user transactions, `ANY 1 (pg_b, pg_c)`, with failover only to a standby that holds every acknowledged commit; measure the latency on a canary first. Owner: database platform team.\n- Fence before promoting: BMC power-off from dbwatch, confirmed before promotion; PostgreSQL disabled at boot on database hosts. Owner: database platform team.\n- One primary endpoint for every client, email-ingest included; no multi-host lists with the old primary first. Owner: email-ingest owners.\n- Promotion guard at the RPO, and alerts on lag at 5 s and on two writable servers. Owner: SRE.\n- Throttle sla-recompute below replication capacity, and run it with `synchronous_commit = local`. Owner: SLA team.\n- Quarantine inbound mail that quotes a ticket number issued on the old timeline unless tenant and Message-ID thread match, with a named reviewer, a 2 hour review deadline and SLA clocks paused for held mail, because genuine replies are held too. Owner: email-ingest owners, review by the support duty lead.\n- Runbook: preserve and copy the old primary before any rewind or rebuild, and analyse the copy in recovery mode; reconcile through the application; re-key colliding identifiers. Owner: database platform team, rehearsed quarterly with the local failover reproduction.',
    },
  },

  leadership: {
    roles: [
      {
        role: 'incident-commander',
        responsibilities: [
          'Order the fence of pg-a before any other recovery work, and keep the decision log',
          'Decide that the lost writes are recovered from pg-a’s copy through the application, not by failback or bulk copy',
          'Declare the RPO breach to the service owner and set the update cadence',
        ],
        constraints: [
          'Does not change production directly',
          'No rewind, rebuild or failback of pg-a until the extraction is verified',
        ],
      },
      {
        role: 'operations-lead',
        responsibilities: [
          'Power off pg-a through the BMC, disable its PostgreSQL unit and remove it from email-ingest, then confirm exactly one writable server',
          'Copy pg-a’s disks and start the copy in recovery (standby.signal, no upstream) in an isolated network',
          'Run the extraction and the re-application in reviewed batches',
        ],
        constraints: [
          'Every re-application batch has a dry run and a second reviewer',
          'One production change at a time',
          'No statement copies rows by primary key from timeline 1 to timeline 2',
          'Inbound mail quoting #4,812,241 to #4,812,341 is held unless its tenant and Message-ID thread match; the support duty lead reviews each within 2 hours, with SLA clocks paused',
        ],
      },
      {
        role: 'communications-lead',
        responsibilities: [
          'Post the status page notice and keep it current',
          'Prepare per-tenant lists of lost, restored and conflicting changes with customer success',
        ],
        constraints: [
          'Every figure comes from an exhibit or the operations lead, with its time',
          'Ticket numbers from the stranded emails are never sent to a tenant before they are re-keyed',
        ],
      },
      {
        role: 'scribe',
        responsibilities: ['Record LSNs, times, fence confirmation and every batch applied, with its reviewer'],
        constraints: ['Records observations and decisions, not who is at fault'],
      },
      {
        role: 'subject-matter-expert',
        responsibilities: [
          'The DBA reads the WAL and builds the row-by-row comparison with timeline 2',
          'The ticket-api owner provides the re-application path with conflict detection',
          'The data protection officer assesses the loss and the cross-tenant number collisions',
        ],
        constraints: ['Advise the operations lead; make no production change on their own'],
      },
      {
        role: 'business-owner',
        responsibilities: [
          'Agree the tenant notice and any service credit for the RPO breach',
          'Decide how conflicts are resolved: by tenant admins, not by the company',
        ],
        constraints: ['Tenants hear about lost data from us before they find it themselves'],
      },
    ],
    stakeholders: [
      {
        audience: 'engineering',
        needs:
          'Fence status, the fork point, counts per window, who is changing what, and the rule that nothing touches pg-a’s disks except the copy.',
        cadence: '15 minutes in the incident channel',
      },
      {
        audience: 'support',
        needs:
          'What to tell customers who report reopened tickets, vanished replies or emails without a ticket, what not to promise, and how to recognise a stranded email from its auto-reply number.',
        cadence: '30 minutes',
      },
      {
        audience: 'customer-success',
        needs:
          'Which tenants are affected and how much, when each tenant gets its list, and how conflicts will be handed to tenant admins.',
        cadence: '60 minutes, and when the lists are ready',
      },
      {
        audience: 'executives',
        needs:
          'That acknowledged customer data was lost and is being restored, how much and for how many tenants, the RPO breach against the service tier, the privacy assessment, and the decision about synchronous replication.',
        cadence: '60 minutes, or at once if the scope widens',
      },
      {
        audience: 'customers',
        needs:
          'Tenant admins: that changes saved in a 22 second window, and some support emails received after 03:52, were not kept, that we are restoring them, and what they will need to review.',
        cadence: 'status page at once, then on each milestone; a per-tenant notice with the list',
      },
    ],
    impactData: [
      {
        id: 'lost-tx',
        label: 'User transactions acknowledged by pg-a and absent on pg-b (window A)',
        value: 919,
        unit: 'transactions',
        exhibit: 'wal-after-switch',
        note: '930 commits less 11 sla-recompute batches',
      },
      {
        id: 'rpo-incurred',
        label: 'RPO incurred, last replayed to last lost commit',
        value: 22.4,
        unit: 's (stated RPO 5 s)',
        exhibit: 'wal-after-switch',
      },
      {
        id: 'rto-incurred',
        label: 'Failure to first successful write on pg-b',
        value: 38,
        unit: 's (stated RTO 5 min)',
        exhibit: 'dbwatch-log',
      },
      {
        id: 'stranded-emails',
        label: 'Inbound emails stored only on pg-a at 04:45',
        value: 187,
        unit: 'emails (75 new tickets, 112 replies)',
        exhibit: 'pg-a-status',
      },
      {
        id: 'email-rate',
        label: 'Inbound emails now going to pg-a',
        value: 5,
        unit: 'emails per minute',
        exhibit: 'status-0440',
      },
      {
        id: 'reports',
        label: 'Customer reports by 04:35',
        value: 41,
        unit: 'reports from 23 tenants',
        exhibit: 'support-reports',
      },
      {
        id: 'tl2-tx',
        label: 'Transactions on pg-b since 03:14:45 that a failback would discard, by 04:45',
        value: 222000,
        unit: 'transactions (about)',
        exhibit: 'after-failback',
      },
    ],
    priorities: {
      decision:
        'At 04:45 the leads know that window A is lost from pg-b and that pg-a is running and taking about 5 emails a minute. They must choose the order of recovery and how the lost writes come back.',
      options: [
        {
          id: 'fence-preserve-reapply',
          text: 'Fence pg-a now, copy it, extract and re-apply through the application, then notify tenants',
          tradeoff:
            'Stops the growing loss within minutes and keeps the only copy of the lost writes. It takes hours of careful work, and tenants must review the conflicts. Redundancy stays reduced until pg-a is rebuilt from a base backup.',
        },
        {
          id: 'restore-redundancy-first',
          text: 'Rewind pg-a and attach it as a standby first, because a second failure now would be worse',
          tradeoff:
            'Feels responsible. It destroys the only copy of window A and of the stranded emails, which no later work can bring back. A new standby can be built from pg-b instead.',
        },
        {
          id: 'fail-back',
          text: 'Fail back to pg-a, which has the newest data',
          tradeoff:
            'Restores 22 seconds of changes and discards about 222,000 transactions made since, and more every second. The split brain continues in the other direction.',
        },
      ],
      constraints: [
        'Exactly one writable server before any other step',
        'Nothing overwrites pg-a’s data before the extraction is verified',
        'Lost writes re-enter through the application, with conflicts decided by the data owners',
        'No ticket number is reused across tenants',
      ],
    },
    escalation: [
      {
        when: 'Now: acknowledged customer data has been lost, beyond the stated RPO',
        to: 'The executive on call and the service owner of helpdesk-db',
        why: 'An RPO breach is a broken commitment to every tenant, possibly with service credits. It needs an owner above the incident before customers are told.',
      },
      {
        when: 'As soon as ticket numbers are found to collide across tenants',
        to: 'The data protection officer',
        why: 'Customers hold numbers that point to other tenants’ tickets, and a careless re-ingestion could attach one tenant’s emails to another’s ticket. Accidental loss of personal data can itself be reportable, and the assessment has a legal clock.',
      },
      {
        when: 'If the copy of pg-a cannot be read, or its WAL ends before 1C4/BFF83D70',
        to: 'The incident commander, who informs the executive on call',
        why: 'Then some of window A is lost for good, and the tenant notices change from "being restored" to "lost".',
      },
    ],
    referenceUpdates: [
      {
        id: 'status-0505',
        audience: 'customers',
        at: '05:05',
        whatHappened:
          'A database server failed at 03:14 UTC and service moved automatically to a standby. Changes saved between about 03:13:45 and 03:14:07 UTC were not carried over. Some support emails received since 03:52 UTC were stored on the failed server and have not reached your queue.',
        impact:
          'If you resolved, replied to, edited or created a ticket in those 22 seconds, it may show its earlier state. Some emails sent to your support address after 03:52 may not appear as tickets yet.',
        currentState:
          'The failed server is isolated and its data is preserved. Nothing saved since 03:14:45 is affected.',
        actions:
          'We are restoring the missing changes and emails from the preserved data. Where someone has changed the same ticket since, we will not overwrite their work: we will send your admins a list to review. Ticket numbers #4,812,241 to #4,812,341 in automatic replies sent between 03:52 and 04:58 UTC are void: they may belong to another account’s ticket. Replies quoting them are held until we match them to the right ticket, and the senders will receive new numbers.',
        nextUpdate: '06:00 UTC, or sooner when restoration starts',
        unknowns: 'The exact number of affected tickets per account; you will receive your own list.',
        annotation:
          'Tenant admins need to know whether to redo work. The update gives the exact time window, says what is safe, and tells them not to redo anything yet, so the restoration does not collide with manual fixes.',
        alternatives: [
          {
            text: '"We experienced a brief database failover. Service is fully restored."',
            whyWorse:
              'True for availability and false for data. Customers whose tickets reopened learn that we either did not know or did not say.',
          },
          {
            text: '"Asynchronous replication lag caused a 22.4 s RPO breach on timeline 1."',
            whyWorse:
              'Accurate and useless to a support team lead: no window in their terms, no action, no reassurance about later work.',
          },
        ],
      },
      {
        id: 'support-0450',
        audience: 'support',
        at: '04:50',
        whatHappened:
          'The database failover at 03:14 lost changes saved in a 22 second window before it. Separately, some inbound emails since 03:52 went to the failed server.',
        impact:
          'Expect reports of resolved tickets open again, missing replies or notes, missing new tickets, and emails that never became tickets. An auto-reply ticket number from after 03:52 may belong to another customer’s ticket in our system.',
        currentState: 'The failed server is being isolated now; the data is preserved and will be restored.',
        actions:
          'Tell customers their change was received and will be restored, and ask them not to redo it yet. Never look up or quote a ticket number from an auto-reply sent after 03:52; tag the report "stranded-email" instead.',
        nextUpdate: '05:20',
        unknowns: 'When each customer’s data will be back; do not promise a time.',
        annotation:
          'Support is the first line and the main privacy risk: looking up an auto-reply number would show another tenant’s ticket. The update gives them a script and one hard rule.',
        alternatives: [
          {
            text: '"Ask affected customers to re-enter their changes."',
            whyWorse:
              'Creates exactly the conflicts the restoration must then untangle, and puts the cost of our failure on customers.',
          },
        ],
      },
      {
        id: 'exec-0500',
        audience: 'executives',
        at: '05:00',
        whatHappened:
          'A hardware failure at 03:14 triggered an automatic failover that worked as configured but lost 22 seconds of saved customer changes: 919 transactions. How many tenants they belong to comes from the preserved copy within the hour. The failed server then restarted unattended and received some customer emails until we isolated it at 04:58.',
        impact:
          'Our stated recovery point is 5 seconds; we lost 22. About 250 emails and their ticket numbers are affected, and some of those numbers collide with other tenants’ tickets. The data protection officer is assessing it.',
        currentState: 'Contained: one writable server, the failed one preserved. Restoration starts within the hour.',
        actions:
          'We restore from the preserved server through the application and send each tenant its list. The decision you will be asked for this week: synchronous replication for ticket data, which adds about 12 ms to a ticket update against a 138 ms p95 and stops this class of loss.',
        nextUpdate: '06:00',
        unknowns:
          'How many changes will conflict with work done since; whether service credits apply under the tier terms.',
        annotation:
          'Executives need the commitment broken (5 s against 22 s), the scale as far as it is known, the privacy exposure, and the decision coming to them with its price.',
        alternatives: [
          {
            text: '"Failover completed in 38 seconds, well within our 5 minute RTO."',
            whyWorse: 'Reports the objective we met and hides the one we missed.',
          },
        ],
      },
    ],
    referenceImpact: {
      estimates: [
        {
          id: 'stranded-at-fence',
          label: 'Emails stranded on pg-a when it is fenced',
          low: 222,
          high: 312,
          unit: 'emails',
          arithmetic:
            '187 at 04:45, and all 8 email-ingest connections are already on pg-a, so 5 emails per minute arrive there. Fenced at 04:52: 187 + 5 × 7 = 222. If fencing slips to 05:10: 187 + 5 × 25 = 312. In hindsight, fencing at 04:58 left 252.',
        },
        {
          id: 'new-ticket-collisions',
          label: 'Tickets created on pg-a whose numbers pg-b has given to other tickets',
          low: 89,
          high: 125,
          unit: 'tickets',
          arithmetic:
            '40% of inbound emails create a ticket (75 of 187). Every number pg-a issues is at least #4,812,241, and pg-b passed that at about 03:15. Low: 222 × 0.4 = 88.8, rounded up to 89. High: 312 × 0.4 = 124.8, rounded up to 125.',
        },
        {
          id: 'tenants-to-notify',
          label: 'Tenants to notify',
          low: 171,
          high: 483,
          unit: 'tenants',
          arithmetic:
            'Low: the 171 tenants with window A transactions, counted in the copy at 05:40, if every email sender’s tenant is among them. High: 171 plus one new tenant per stranded email, new tickets and replies alike. At the 05:10 end of the stranded range that is 125 new tickets (the high end of the collision estimate) + 187 replies = 312, so 171 + 312 = 483; at the actual 04:58 fence, 101 + 151 = 252 gives 423. The final count was 214: 171 + 64 email tenants − 21 in both.',
        },
      ],
      assumptions: [
        'Inbound email continues at 5 per minute, all of it to pg-a',
        'The 40% share of emails that create tickets holds',
        'Window A is complete in pg-a’s WAL up to 1C4/BFF83D70',
        'In the upper bound, every stranded email comes from a different tenant not in window A',
        'An open ticket gets 0.2 customer replies per hour (used for the held-mail count)',
        '17% of customers’ mail clients drop the In-Reply-To header',
      ],
    },
    rubric: [
      {
        id: 'fence-decision-logged',
        criterion: 'Logs the decision to fence pg-a first, with the evidence and its cost',
        looksLike:
          'The log names the emails arriving on pg-a per minute, the confirmation that only one server is writable, and that redundancy stays reduced until pg-a is rebuilt.',
      },
      {
        id: 'commitment-named',
        criterion: 'Names the broken commitment in every audience’s terms',
        looksLike:
          'A 22 second window for tenants, 22 s against a 5 s RPO for executives, and a script for support, each with what is safe.',
      },
      {
        id: 'privacy-escalated',
        criterion: 'Escalates the cross-tenant number collision before any tenant is contacted',
        looksLike:
          'The data protection officer is involved before notices go out, and support is told never to look up an auto-reply number from the split-brain window.',
      },
      {
        id: 'no-redo-ask',
        criterion: 'Does not ask customers to redo their work',
        looksLike:
          'Updates say the changes will be restored and conflicts sent for review, so manual fixes do not collide with the restoration.',
      },
      {
        id: 'decision-with-price',
        criterion: 'Brings the synchronous replication decision to its owner with its price',
        looksLike:
          'About 12 ms per ticket update against a 138 ms p95, the need for a quorum of two standbys, and what blocks if both are missing.',
      },
    ],
  },

  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'de1d7b84cbf7a5ad',
    limitations:
      'New incident (P7B.5) reviewed by an independent model against PostgreSQL 17 docs (failover, synchronous_commit, pg_rewind, pg_waldump, recovery functions); observed exhibits matched to Part 7.0 and new PostgreSQL 17.2 runs; RPO, lost-commit and cache arithmetic recomputed; findings applied and re-reviewed. Leadership is self-assessed rehearsal. No human review.',
  },
})
