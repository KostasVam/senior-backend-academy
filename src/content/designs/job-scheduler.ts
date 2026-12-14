import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-job-scheduler',
  title: 'Distributed job scheduler',
  summary:
    'Fire tens of millions of one-off and recurring jobs at their due time across several scheduler instances, at least once, and stay correct when workers, schedulers or the job store fail.',
  difficulty: 'advanced',
  tags: ['scheduler', 'cron', 'at-least-once', 'leases', 'skip-locked', 'idempotency', 'fencing'],
  relatedModules: ['distributed-systems', 'databases', 'rabbitmq', 'concurrency'],
  estimatedMinutes: 60,

  sections: {
    problem: {
      brief:
        "Many teams need work to happen later: send a reminder in three days, retry a settlement at 02:00, build a report every Monday at 06:00 in the customer's time zone. Today each team runs its own cron hosts and in-process timers. Jobs disappear on restarts and run twice after a failover.\n\nDesign a shared scheduling service for one-off and recurring jobs. It stores tens of millions of scheduled jobs and triggers each one at its due time by calling the service that owns it.",
      prompts: [],
      reference:
        'Storing a job and firing it from one machine is easy. The substance is elsewhere: how due jobs are found among tens of millions without scanning, how several scheduler instances share the work without firing a job twice or not at all, how a crashed worker is detected and its job recovered, what happens to firings that were missed during downtime, and the honest statement that execution is at-least-once, so handlers have to be idempotent.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm with the interviewer before designing.',
      prompts: [
        "What kinds of schedule are supported, and what is a job's target?",
        'What happens when a run fails, or is still running when the next one is due?',
        'What happens to firings that were missed while the scheduler was down?',
      ],
      reference:
        "- Create a **one-off** job (fire at an instant) or a **recurring** job (cron expression with a time zone, or a fixed interval), with a target (an HTTP endpoint or a topic) and a payload. Pause, resume, update, cancel.\n- Fire each occurrence at or shortly after its due time by invoking the target with a **stable run id**.\n- On failure, **retry** with backoff up to a limit, then mark the run dead and tell the owner.\n- Per-job policies: a **misfire policy** for occurrences missed during downtime (fire once now, skip, or fire each one), an **overlap policy** for a run that is still going when the next is due (skip, queue or allow), and a timeout.\n- Query job state and run history.\n\nOut of scope unless asked: dependencies between jobs (workflows), running tenants' code on the platform, sub-second precision.",
      rubric: [
        {
          id: 'schedules',
          text: 'Covers one-off and recurring schedules, including the time zone of a cron expression',
          weight: 2,
          level: 'must',
        },
        {
          id: 'retries',
          text: 'Specifies retry behaviour and a terminal state for runs that keep failing',
          weight: 2,
          level: 'must',
        },
        { id: 'policies', text: 'Raises misfire and overlap policies as per-job choices', weight: 2, level: 'senior' },
        { id: 'scope', text: 'Excludes workflows and arbitrary code execution explicitly', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief:
        'State the non-functional requirements. Be precise about the delivery guarantee and about what "on time" means.',
      prompts: [
        'How late may a job start, normally and during a spike?',
        'Which delivery guarantee do you promise to job owners?',
        'When the job store is unavailable, which is preferable: late, lost or duplicated?',
      ],
      reference:
        "- **Timeliness:** 99% of runs start within a few seconds of their due time under normal load, and within 5 minutes during the known spikes at round times.\n- **Delivery:** at-least-once. An acknowledged job is never silently dropped. Duplicate invocations are possible, rare, and recognisable by the run id.\n- **Durability:** an acknowledged job survives the loss of any single node.\n- **Failure preference:** when the job store is unreachable, jobs are **late**, not lost and not duplicated.\n- **Scale:** 20 million stored jobs and 100 million runs per day, with bursts at the top of the hour and at midnight.\n- **Isolation:** one team's slow or failing handler does not delay other teams' jobs.",
      rubric: [
        {
          id: 'timeliness',
          text: 'Defines lateness as a measurable objective, separately for normal load and spikes',
          weight: 2,
          level: 'must',
        },
        {
          id: 'guarantee',
          text: 'Promises at-least-once and says that duplicates are possible',
          weight: 3,
          level: 'must',
        },
        {
          id: 'preference',
          text: 'States the preferred failure outcome (late over lost or duplicated)',
          weight: 2,
          level: 'senior',
        },
        { id: 'isolation', text: 'Requires isolation between tenants', weight: 1, level: 'senior' },
      ],
    },
    workload: {
      brief:
        'Assume: 20 million scheduled jobs stored, 100 million runs per day, an average handler call of 2 seconds, and 2 million jobs due at exactly 00:00 UTC that should all be started within 5 minutes.',
      prompts: [
        'Is the load even over the day? Why not?',
        'How many state changes does one run cause in the job store?',
      ],
      reference:
        'The load is **bursty by nature**, because people schedule at round times: on the hour, and above all at midnight. The average is about 1,160 runs per second, but the midnight burst needs about 6,700 per second, nearly six times as much.\n\nThe job store is **write-heavy**. One run is several state changes: claim the occurrence, start it, extend its lease, complete it, and advance the next fire time of a recurring job.\n\nMost stored jobs are due far in the future and are cold. Only the few due in the next seconds matter, so everything hinges on finding them through an index or bucket ordered by due time.\n\nRun durations have a long tail: most handler calls take a second or two, a few take minutes.',
      rubric: [
        {
          id: 'bursty',
          text: 'Identifies round-time bursts as the sizing case, not the average',
          weight: 2,
          level: 'must',
        },
        {
          id: 'writes',
          text: 'Counts several store writes per run and calls the store write-heavy',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'cold',
          text: 'Notes that almost all jobs are cold and that lookup by due time is the critical access path',
          weight: 2,
          level: 'must',
        },
      ],
    },
    capacity: {
      brief:
        'Estimate dispatch rates, the worker fleet, lease traffic and history storage. Work through the steps below.',
      prompts: ['What do the numbers say about the job store, and about how to size workers?'],
      reference:
        'The average says little; the midnight burst sizes everything. It needs almost six times the average dispatch rate and 267 workers instead of 47, so the fleet should scale on a schedule, not stay at peak size all day.\n\nWith four to five state changes per run, the burst means roughly 30,000 row changes per second. One relational primary only sustains that when claims and completions are **batched**, and this pressure is what eventually pushes large installations to partition the job store.\n\nStorage is dominated by run history, not by job definitions, so history is partitioned by time and old partitions are dropped.',
      rubric: [
        {
          id: 'burst',
          text: 'Sized dispatch rate and workers from the burst and compared them with the average',
          weight: 2,
          level: 'must',
        },
        { id: 'concurrency', text: 'Derived concurrent runs as rate times duration', weight: 2, level: 'must' },
        {
          id: 'store-pressure',
          text: 'Translated runs into store writes and concluded that batching or partitioning is needed',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief: 'Define the API for job owners and the contract between the scheduler and a job handler.',
      prompts: [
        'How is a recurring schedule expressed?',
        'What identifies one run, and does it change between retries?',
        'How does a handler report success, permanent failure or "still working"?',
      ],
      reference:
        '**For job owners**\n\n```\nPOST /v1/jobs\nIdempotency-Key: 3b1f...\n{ "name": "weekly-report-4711",\n  "schedule": { "cron": "0 6 * * MON", "timeZone": "Europe/Berlin" },\n  "target": { "type": "http", "endpoint": "reports/run" },\n  "payload": { "customerId": "c-4711" },\n  "retry": { "maxAttempts": 5, "backoff": "exponential" },\n  "misfire": "fire-once", "overlap": "skip", "timeoutSeconds": 300 }\n-> 201 { "jobId": "j-93ab", "nextFireAt": "2027-01-04T05:00:00Z" }\n\nPOST /v1/jobs/{id}/pause     DELETE /v1/jobs/{id}\nGET  /v1/jobs/{id}/runs\n```\n\nA one-off job uses `"schedule": { "at": "2027-01-15T02:00:00Z" }`.\n\n**To the handler**\n\n```\nPOST https://reports.internal/run\nScheduler-Run-Id: j-93ab:2027-01-04T05:00:00Z\nScheduler-Attempt: 2\n-> 2xx done   202 accepted, will report   4xx permanent failure (408, 429: retry)   5xx or timeout: retry\n\nPOST /v1/runs/{runId}/heartbeat     POST /v1/runs/{runId}/complete\n```\n\nThe **run id is the job id plus the scheduled time** of the occurrence. It is identical for every retry and survives a scheduler failover, so the handler can use it as an idempotency key. The attempt number travels separately.',
      rubric: [
        {
          id: 'schedule',
          text: 'Expresses recurring schedules with an explicit time zone and one-off schedules as an instant',
          weight: 2,
          level: 'must',
        },
        {
          id: 'run-id',
          text: 'Gives every occurrence a run id that is stable across retries',
          weight: 3,
          level: 'must',
        },
        {
          id: 'outcomes',
          text: 'Distinguishes success, retryable failure and permanent failure in the handler contract',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'long-running',
          text: 'Provides heartbeat or asynchronous completion for long runs',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    dataModel: {
      brief:
        'Design the storage for jobs and runs. Show how due jobs are found and how one occurrence is claimed by exactly one scheduler.',
      prompts: [
        'Which index or partitioning makes "what is due now?" cheap?',
        'How do several schedulers avoid claiming the same job?',
        'What is stored for a recurring job: every future occurrence, or something else?',
        'What records that a worker currently holds a run?',
      ],
      reference:
        "**jobs**: `id`, `tenant_id`, schedule (cron and zone, or instant), target, payload, policies, `status`, `next_fire_at` (UTC). A partial index on `next_fire_at` for active jobs turns \"what is due?\" into a short range scan at the head of the index.\n\n**runs**: unique key `(job_id, scheduled_for)`, `status` (queued, running, succeeded, failed, dead), `attempt`, `lease_owner`, `lease_expires_at`. Partitioned by day.\n\n**Claiming due jobs**, in one transaction:\n\n```sql\nSELECT id, next_fire_at FROM jobs\n WHERE status = 'active' AND next_fire_at <= now()\n ORDER BY next_fire_at\n LIMIT 500\n FOR UPDATE SKIP LOCKED;\n-- per job: INSERT INTO runs (job_id, scheduled_for, status) VALUES (?, ?, 'queued');\n--          UPDATE jobs SET next_fire_at = ? WHERE id = ?;   -- next occurrence, or NULL\nCOMMIT;\n```\n\n`SKIP LOCKED` lets several schedulers poll at once: each skips rows another transaction has locked instead of waiting for them. The run row and the new `next_fire_at` commit together, so an occurrence is either fully claimed or not at all. The unique key on runs is a second line of defence: two schedulers that somehow fire the same occurrence collide on the insert.\n\nOnly the **next** occurrence of a recurring job is stored. It is computed in the job's time zone and saved as a UTC instant.\n\nThe alternative model is **time buckets** in a partitioned key-value store: the partition key is a shard number plus the minute, and a scheduler that owns the shard reads one partition per minute.",
      rubric: [
        {
          id: 'due-index',
          text: 'Finds due jobs through an index or bucket ordered by due time, never a scan',
          weight: 3,
          level: 'must',
        },
        {
          id: 'claim',
          text: 'Makes the claim atomic and safe under concurrent schedulers (row locks with skip, or conditional writes)',
          weight: 3,
          level: 'must',
        },
        {
          id: 'run-key',
          text: 'Keys a run by job and scheduled time so a double firing collides',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'next-only',
          text: 'Stores only the next occurrence of a recurring job, as a UTC instant derived from a zoned schedule',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lease-fields',
          text: 'Models the worker lease (owner, expiry, attempt) on the run',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: where jobs are stored, what finds due jobs, how runs reach the workers, how handlers are invoked, and how a dead worker is noticed.',
      prompts: [
        'Why separate finding due jobs from executing them?',
        'What happens if a scheduler crashes between claiming a run and handing it over?',
        'How does the system notice that a worker died in the middle of a run?',
      ],
      reference:
        '- **Scheduler API:** validates and stores jobs.\n- **Schedulers** (several instances, no leader): each polls the job store with the claim transaction and then publishes the run ids to a work queue. Publishing happens after the commit. A run that stays `queued` without being picked up is published again, so the runs table doubles as an outbox: a crash between commit and publish delays a run but cannot lose it.\n- **Work queue:** separates finding due jobs, which is fast and batchable, from executing them, which is slow and variable. It absorbs the midnight burst.\n- **Dispatch workers:** take a message, **lease** the run with a conditional update (queued to running, attempt incremented, expiry set), invoke the handler, extend the lease by **heartbeat** while waiting, record the outcome, then acknowledge the message.\n- **Reaper** (part of the schedulers): puts runs whose lease expired back to queued, or marks them dead after the last attempt.\n- **Handlers** belong to the teams and deduplicate on the run id.\n\nNo component talks to its peers. All coordination goes through the job store.',
      rubric: [
        {
          id: 'separate',
          text: 'Separates scheduling from execution with a buffer between them',
          weight: 2,
          level: 'must',
        },
        {
          id: 'no-loss-handoff',
          text: 'Closes the gap between claiming a run and enqueuing it (outbox or republish)',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'lease',
          text: 'Detects dead workers through leases and heartbeats and requeues their runs',
          weight: 3,
          level: 'must',
        },
        {
          id: 'multi-scheduler',
          text: 'Runs several schedulers and explains what coordinates them',
          weight: 2,
          level: 'must',
        },
      ],
    },
    technology: {
      brief:
        'Choose technologies for the job store and the hand-off to workers. Explain why the schedule itself is not kept in a message broker.',
      prompts: [
        'Why this job store?',
        'Which queue, and why not a log such as Kafka?',
        "Why not let a broker's delayed delivery do the scheduling?",
      ],
      reference:
        "- **PostgreSQL** as the job store. Transactions make the claim atomic, `FOR UPDATE SKIP LOCKED` (PostgreSQL 9.5 and later, MySQL 8.0 and later) lets schedulers poll concurrently, and a synchronous standby protects acknowledged jobs. The cost is churn: every run updates an indexed column, so the jobs table needs aggressive autovacuum and the runs table needs partitions that can be dropped.\n- **A work queue with per-message acknowledgement** (RabbitMQ quorum queues, or SQS). A message is redelivered when its consumer dies, and one slow run does not block others. Kafka works for short, uniform jobs, but a slow run holds up its partition and offsets cannot acknowledge out of order.\n- **Not broker-side delays** for the schedule: SQS delays a message by at most 15 minutes, and RabbitMQ's message TTL with dead-lettering expires messages only at the head of a queue, so it suits short, uniform delays. Neither lets you query, update or cancel a pending job. A Redis sorted set scored by fire time is a real delay queue for short horizons, but its durability rests on Redis persistence and asynchronous replication.\n- **No coordination service** in this design: the database arbitrates. Partitioned ownership (see the variants) needs one, for example etcd.\n\nBefore building any of this: a clustered Quartz with a JDBC job store, a workflow engine, or a cloud scheduler covers many needs at moderate scale.",
      rubric: [
        {
          id: 'store',
          text: 'Justifies the job store by the need for an atomic, concurrent claim and durable acknowledgement',
          weight: 2,
          level: 'must',
        },
        {
          id: 'queue',
          text: 'Chooses the queue by acknowledgement and head-of-line behaviour',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'broker-delay',
          text: 'Explains the limits of broker-side delays for long-horizon, cancellable schedules',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'churn',
          text: 'Names the operational cost of an update-heavy table (vacuum, bloat, partitioning)',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    scaling: {
      brief: 'Explain how the design scales, where it stops, and how you would take it further.',
      prompts: [
        'What is the first bottleneck?',
        'How do you handle the midnight burst?',
        'When is one poller group no longer enough, and what replaces it?',
      ],
      reference:
        '- **Schedulers** scale by adding instances; `SKIP LOCKED` spreads due jobs among them. Claims are batches of a few hundred jobs, so the cost per job is small.\n- **Workers** scale on the age of the oldest queued run. The midnight burst is predictable, so scale ahead of it on a schedule.\n- **The job store primary is the first bottleneck.** Reduce its load by batching state changes, and by **spreading the burst**: let owners ask for "some time in this hour" and add jitter to default daily schedules. The 5-minute objective exists so that the queue can flatten the peak.\n- **Beyond one primary:** shard the job store by a hash of the job id. Firing never needs a cross-shard query, so each shard can have its own primary and its own schedulers, which still claim with `SKIP LOCKED` and need no owner. Only when schedulers own shards exclusively (for in-memory timers) does ownership need leases and fencing; that is **partitioned ownership**.\n- **Tenants:** per-target concurrency limits keep one team from occupying the whole worker fleet.',
      rubric: [
        {
          id: 'bottleneck',
          text: 'Identifies the job store primary as the first bottleneck',
          weight: 2,
          level: 'must',
        },
        {
          id: 'burst',
          text: 'Flattens or pre-scales for round-time bursts (jitter, scheduled scaling, queue as buffer)',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'shard',
          text: 'Scales further by sharding on job id, and recognises that exclusive shard ownership, not sharding itself, needs leases and fencing',
          weight: 2,
          level: 'staff',
        },
        { id: 'tenant-limit', text: 'Limits concurrency per tenant or target', weight: 1, level: 'senior' },
      ],
    },
    consistency: {
      brief:
        'State exactly what is guaranteed about how many times a job runs, and what the lease does and does not guarantee.',
      prompts: [
        'Can the scheduler provide exactly-once execution? Why or why not?',
        'A worker pauses for a minute and then carries on: what protects the run?',
        'Whose clock decides that a job is due or a lease has expired?',
      ],
      reference:
        "- **The job store is the single source of truth** and is strongly consistent: one primary, synchronous standby. When it is unreachable nothing fires. That is the chosen side of the trade-off: late, not duplicated.\n- **An occurrence is recorded exactly once** (unique run key). **Its execution is at-least-once.** A handler can be invoked twice when a lease expires, an acknowledgement is lost, or a call times out although the handler succeeded. Exactly-once execution of a side effect in another system is not achievable, because the scheduler cannot invoke the handler and record the outcome atomically. What can be built is an exactly-once *effect*: at-least-once delivery plus a handler that deduplicates on the run id.\n- **At-most-once** is offered per job: the run is marked done before the call. It suits jobs where a duplicate is worse than a miss.\n- **Leases depend on time.** A paused worker may believe it still holds a lease that has expired. So the attempt number acts as a **fencing token**: heartbeats and completions are conditional on the run still being `running` at that attempt, and a stale worker's write is rejected. That protects the scheduler's records, not the handler's side effect, which again relies on idempotency.\n- **One clock:** due times and lease expiry are compared against the database's `now()`, not against each instance's clock.",
      rubric: [
        {
          id: 'no-exactly-once',
          text: 'States that exactly-once execution is not achievable and explains the gap',
          weight: 3,
          level: 'must',
        },
        {
          id: 'idempotent-handler',
          text: 'Places deduplication in the handler, keyed by the run id',
          weight: 3,
          level: 'must',
        },
        {
          id: 'fencing',
          text: 'Uses a fencing token or conditional write so a stale lease holder cannot overwrite newer state',
          weight: 2,
          level: 'senior',
        },
        { id: 'at-most-once', text: 'Offers at-most-once as an explicit per-job choice', weight: 1, level: 'staff' },
        { id: 'clock', text: "Avoids comparing times across different machines' clocks", weight: 1, level: 'staff' },
      ],
    },
    failure: {
      brief: 'Walk through the failure of each component and what happens to jobs that were due meanwhile.',
      prompts: [
        'A scheduler dies in the middle of a claim: what happens?',
        'A worker dies in the middle of a run: what happens?',
        'The whole service was down for 20 minutes: what happens to jobs that were due?',
      ],
      reference:
        "- **Scheduler dies during a claim:** the transaction rolls back, the row locks disappear, another instance claims those jobs on its next poll.\n- **Scheduler dies after commit, before publishing:** the run is `queued` in the store but not in the queue. The republish sweep picks it up.\n- **Worker dies during a run:** heartbeats stop, the lease expires, the reaper requeues the run, and the next lease moves it to the next attempt number. The handler may be invoked a second time.\n- **Handler fails or times out:** retry with exponential backoff and jitter up to the limit, then mark the run dead and alert the owner. A timeout does not mean the handler did nothing.\n- **Queue unavailable:** runs accumulate as `queued` in the store and are published when it returns.\n- **Job store unavailable:** nothing fires. Workers finish what they hold and keep retrying the completion write.\n- **Downtime of the service (misfires):** on recovery, many jobs are overdue. Each job's **misfire policy** decides: fire once now, skip to the next occurrence, or fire each missed occurrence up to a cap. Kubernetes CronJobs expose part of the same decisions: skipping a run that cannot start within `startingDeadlineSeconds`, and allowing, forbidding or replacing overlapping runs with `concurrencyPolicy`. Catch-up is rate-limited so that recovery does not stampede the handlers.",
      rubric: [
        {
          id: 'scheduler-crash',
          text: 'Shows that a scheduler crash at any point neither loses nor permanently locks a job',
          weight: 2,
          level: 'must',
        },
        {
          id: 'worker-crash',
          text: 'Recovers runs of dead workers by lease expiry and accepts the possible duplicate',
          weight: 2,
          level: 'must',
        },
        {
          id: 'misfire',
          text: 'Defines misfire handling per job and throttles catch-up after downtime',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'timeout-ambiguity',
          text: 'Treats a timed-out handler call as an unknown outcome, not as a failure',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    security: {
      brief: 'Consider what a shared scheduler lets tenants do to each other and to the internal network.',
      prompts: [
        'The scheduler calls endpoints that tenants configure: what could go wrong?',
        'How does a handler know that a call really came from the scheduler?',
        'How could one tenant exhaust the service?',
      ],
      reference:
        '- **Target control:** the scheduler makes requests from inside the network to addresses that tenants supply. Arbitrary URLs would make it a server-side request forgery tool. Targets are registered per tenant and jobs refer to a registered endpoint.\n- **Authenticated invocations:** a handler endpoint triggers side effects, so it must verify the caller: mutual TLS, or a signature over the body, the run id and a timestamp.\n- **Tenant isolation:** a tenant can read and change only its own jobs. Quotas on the number of jobs, the minimum interval and the firing rate stop a single mistake ("every second, for a million users") from consuming the fleet.\n- **Payloads:** limited in size, encrypted at rest, kept out of logs. Prefer references to data over the data itself, and never store long-lived credentials in a payload.\n- **Audit:** who created, changed, paused or cancelled a job. Cancelling a settlement job is as sensitive as editing it.',
      rubric: [
        { id: 'ssrf', text: 'Restricts job targets to registered endpoints', weight: 2, level: 'must' },
        { id: 'auth-invocation', text: 'Authenticates the scheduler to the handler', weight: 2, level: 'senior' },
        { id: 'quotas', text: 'Applies per-tenant quotas on jobs and firing rate', weight: 2, level: 'senior' },
        { id: 'payload', text: 'Treats payloads as sensitive data', weight: 1, level: 'senior' },
      ],
    },
    monitoring: {
      brief:
        'Say what you would measure and alert on. Consider how you would notice that the scheduler has silently stopped.',
      prompts: [
        "What is the main indicator of the service's health?",
        'How do you detect that nothing is firing at all?',
        'Which signals point at duplicates or dying workers?',
      ],
      reference:
        '- **Scheduling delay**: actual start minus scheduled time, as percentiles. This is the service-level indicator.\n- **Overdue jobs**: the number of active jobs with a due time older than a threshold, and the age of the oldest. It rises when schedulers stall.\n- **A canary job** that fires every minute and is checked by an **external** monitor that alerts when the signal is missing. A scheduler cannot be trusted to report its own death.\n- Queue depth and age of the oldest message; worker slot utilisation.\n- Run outcomes per tenant: succeeded, retried, dead. **Lease expirations** and **rejected stale completions**: the first shows dying workers or leases that are too short, the second shows duplicates actually happening.\n- Job store: claim transaction latency, lock waits, dead tuples on the jobs table, replication lag.\n- Handler latency and error rate per target, which the owners need as well.',
      rubric: [
        { id: 'delay', text: 'Uses scheduling delay as the primary indicator', weight: 2, level: 'must' },
        { id: 'overdue', text: 'Tracks overdue jobs to detect stalled schedulers', weight: 2, level: 'must' },
        { id: 'canary', text: "Adds an externally checked canary or dead-man's switch", weight: 2, level: 'senior' },
        {
          id: 'duplicates',
          text: 'Counts lease expirations and rejected stale writes as evidence of duplicates',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    cost: {
      brief: 'Discuss what the design costs to run and to build, compared with simpler options and with buying.',
      prompts: [
        'Which resources are sized for the burst and idle the rest of the day?',
        'What is the simplest thing that would work for a few thousand jobs?',
        'When would you not build this?',
      ],
      reference:
        "The worker fleet and the job store are sized for a few minutes around midnight. Scheduled scaling of workers, and jitter that spreads the burst, are the main cost levers. Run history is the bulk of the storage and should have a short, explicit retention.\n\n**Simpler:** one database that is both schedule and queue, with workers claiming runs directly using `SKIP LOCKED`. No broker and no separate scheduler tier. It serves a few thousand runs per second, which is more than most organisations need. For a handful of jobs, the platform's own cron facility is enough.\n\n**More elaborate:** partitioned ownership with in-memory timers gives horizontal scale and finer precision, and costs a coordination service, fencing, and a much larger surface for subtle bugs.\n\n**Buying:** cloud schedulers and workflow engines provide at-least-once triggers with retries. Building is justified by volume, by multi-tenant policies they do not offer, or by a requirement to stay inside your own infrastructure. The cost that is easy to overlook is not the service itself: it is teaching every team to write idempotent handlers.",
      rubric: [
        {
          id: 'burst-cost',
          text: 'Identifies burst-sized capacity as the cost driver and proposes scheduled scaling or jitter',
          weight: 2,
          level: 'must',
        },
        { id: 'simpler', text: 'Describes a simpler design and when it is sufficient', weight: 2, level: 'must' },
        {
          id: 'buy',
          text: 'Weighs building against an existing scheduler or managed service',
          weight: 2,
          level: 'senior',
        },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Runs per day', value: '100,000,000' },
      { label: 'Jobs due at exactly 00:00 UTC', value: '2,000,000, all to be started within 5 minutes' },
      { label: 'Average handler call', value: '2 seconds' },
      { label: 'Concurrent calls per dispatch worker', value: '50' },
      { label: 'Lease heartbeat interval', value: 'every 10 seconds per running run' },
      { label: 'Run history', value: '300 bytes per run, kept 30 days' },
    ],
    steps: [
      {
        id: 'average',
        prompt: 'What is the average run rate over a day?',
        unit: 'runs/second',
        expected: 1157,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '100,000,000 ÷ 86,400 seconds = **1,157 runs/second**.',
      },
      {
        id: 'burst',
        prompt: 'What dispatch rate is needed to start the midnight jobs within 5 minutes?',
        unit: 'runs/second',
        expected: 6667,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '2,000,000 ÷ 300 seconds = **6,667 runs/second**, about 5.8 times the average. This, not the average, sizes the system.',
      },
      {
        id: 'workers',
        prompt: 'How many dispatch workers are needed during the midnight burst?',
        unit: 'workers',
        expected: 267,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          'Concurrent runs = rate × duration = 6,667 × 2 s ≈ 13,333. ÷ 50 per worker = 266.7, so **267 workers**. At the average rate: 1,157 × 2 s ≈ 2,315 concurrent runs, ÷ 50 = 46.3, so 47 workers. The fleet should scale on a schedule.',
      },
      {
        id: 'heartbeats',
        prompt: 'How many lease heartbeat writes per second reach the job store during the burst?',
        unit: 'writes/second',
        expected: 1333,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '13,333 concurrent runs ÷ 10 s = **1,333 writes/second**, on top of claims and completions. For 2-second calls a lease longer than the call makes most heartbeats unnecessary; they matter for the long tail.',
      },
      {
        id: 'history',
        prompt: 'How much storage does 30 days of run history need?',
        unit: 'GB',
        expected: 900,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '100,000,000 runs/day × 30 days × 300 bytes = 900,000,000,000 bytes = **900 GB**. Deleting 100 million rows a day with DELETE would be a workload of its own, so history is partitioned by day of `scheduled_for` (a unique key on a partitioned table must include the partition column) and whole partitions are dropped.',
      },
    ],
  },

  variants: [
    {
      id: 'db-poll-queue',
      title: 'Database polling with SKIP LOCKED, work queue to dispatch workers',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Job owners (team services)', pos: [0, 240] },
          { id: 'lb', kind: 'load-balancer', label: 'Load balancer', pos: [220, 240] },
          { id: 'api', kind: 'service', label: 'Scheduler API', instances: 3, pos: [440, 240] },
          { id: 'db', kind: 'sql-db', label: 'Job store primary (jobs, runs)', pos: [660, 240] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [660, 360] },
          {
            id: 'sched',
            kind: 'worker',
            label: 'Schedulers: claim due jobs, requeue expired leases',
            instances: 3,
            pos: [880, 120],
          },
          { id: 'queue', kind: 'rabbitmq', label: 'Work queue (run ids)', instances: 3, pos: [1100, 120] },
          {
            id: 'workers',
            kind: 'worker',
            label: 'Dispatch workers (lease, heartbeat)',
            instances: 60,
            pos: [1320, 240],
          },
          {
            id: 'handlers',
            kind: 'service',
            label: 'Job handlers (owned by teams, idempotent)',
            instances: 2,
            pos: [1540, 240],
          },
          { id: 'mon', kind: 'monitoring', label: 'Metrics, alerts, external canary check', pos: [1100, 360] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'lb', kind: 'sync', label: 'create, pause, cancel' },
          { id: 'e2', from: 'lb', to: 'api', kind: 'sync' },
          { id: 'e3', from: 'api', to: 'db', kind: 'sync', label: 'jobs with next_fire_at' },
          { id: 'e4', from: 'db', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e5', from: 'sched', to: 'db', kind: 'sync', label: 'claim: FOR UPDATE SKIP LOCKED' },
          { id: 'e6', from: 'sched', to: 'queue', kind: 'async-publish', label: 'run id, after commit' },
          { id: 'e7', from: 'queue', to: 'workers', kind: 'consume' },
          { id: 'e8', from: 'workers', to: 'db', kind: 'sync', label: 'lease, heartbeat, complete' },
          { id: 'e9', from: 'workers', to: 'handlers', kind: 'sync', label: 'invoke with run id' },
          { id: 'e10', from: 'mon', to: 'sched', kind: 'observes' },
          { id: 'e11', from: 'mon', to: 'queue', kind: 'observes' },
          { id: 'e12', from: 'mon', to: 'workers', kind: 'observes' },
        ],
      },
      whenToPrefer:
        "The default up to several thousand runs per second, and up to this scenario's midnight burst only with batched claims and completions and the burst spread over a few minutes: the database arbitrates every claim, so there is no leader election and no ownership protocol to get wrong.",
      tradeoffs:
        'The job store primary is the throughput ceiling and a single point whose failover delays every job. Polling adds up to one poll interval of delay. The jobs table is update-heavy and needs vacuum and partition care. The hand-off between store and queue needs a republish sweep.',
    },
    {
      id: 'partitioned-timers',
      title: 'Partitioned ownership with time buckets and in-memory timers',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Job owners', pos: [0, 240] },
          { id: 'api', kind: 'service', label: 'Scheduler API', instances: 3, pos: [220, 240] },
          {
            id: 'store',
            kind: 'nosql-db',
            label: 'Job store: partition = shard + minute',
            instances: 6,
            pos: [440, 240],
          },
          {
            id: 'coord',
            kind: 'service',
            label: 'Coordination service: shard leases with epochs',
            instances: 3,
            pos: [660, 0],
          },
          {
            id: 'sched',
            kind: 'worker',
            label: 'Shard owners: load next buckets into timer wheels',
            instances: 8,
            pos: [660, 120],
          },
          { id: 'log', kind: 'kafka', label: 'Due runs', instances: 3, pos: [880, 120] },
          {
            id: 'workers',
            kind: 'worker',
            label: 'Dispatch workers (scaled to about 270 for midnight)',
            instances: 60,
            pos: [1100, 240],
          },
          { id: 'handlers', kind: 'service', label: 'Job handlers (idempotent)', instances: 2, pos: [1320, 240] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'api', kind: 'sync' },
          { id: 'e2', from: 'api', to: 'store', kind: 'sync' },
          { id: 'e3', from: 'sched', to: 'coord', kind: 'sync', label: 'acquire and renew shard lease' },
          { id: 'e4', from: 'sched', to: 'store', kind: 'sync', label: 'read buckets; record run with epoch check' },
          { id: 'e5', from: 'sched', to: 'log', kind: 'async-publish', label: 'after the run is recorded' },
          { id: 'e6', from: 'log', to: 'workers', kind: 'consume' },
          { id: 'e7', from: 'workers', to: 'store', kind: 'sync', label: 'conditional lease and completion' },
          { id: 'e8', from: 'workers', to: 'handlers', kind: 'sync', label: 'invoke with run id' },
        ],
      },
      whenToPrefer:
        'Run volume beyond what one relational primary can claim and update, or a need for firing precision well below a polling interval.',
      tradeoffs:
        'Ownership of a shard must be decided by leases, and a lease alone does not prevent two owners: every write needs a fencing check in the store. A coordination service becomes a dependency of the firing path. Popular minutes produce very large buckets that need sub-partitioning. Cancelling a job that is already loaded into memory needs extra care. Due runs travel through Kafka, which the reference rejects for runs of uneven length: a slow run holds up its partition and offsets cannot be acknowledged out of order, so this variant suits short, uniform jobs unless the log is replaced by a queue with per-message acknowledgement. Much more to test.',
    },
    {
      id: 'db-as-queue',
      title: 'One database as schedule and queue',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Job owners', pos: [0, 120] },
          { id: 'api', kind: 'service', label: 'Scheduler API', instances: 2, pos: [220, 120] },
          { id: 'db', kind: 'sql-db', label: 'Jobs and runs (PostgreSQL)', pos: [440, 120] },
          { id: 'standby', kind: 'replica', label: 'Standby', pos: [440, 240] },
          {
            id: 'workers',
            kind: 'worker',
            label: 'Workers: claim due runs with SKIP LOCKED, invoke, heartbeat',
            instances: 10,
            pos: [660, 120],
          },
          { id: 'handlers', kind: 'service', label: 'Job handlers (idempotent)', instances: 2, pos: [880, 120] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'api', kind: 'sync' },
          { id: 'e2', from: 'api', to: 'db', kind: 'sync' },
          { id: 'e3', from: 'db', to: 'standby', kind: 'replication' },
          { id: 'e4', from: 'workers', to: 'db', kind: 'sync', label: 'claim, lease, complete' },
          { id: 'e5', from: 'workers', to: 'handlers', kind: 'sync', label: 'invoke with run id' },
        ],
      },
      whenToPrefer:
        'Up to a few thousand runs per second, or whenever operating a broker is not justified. Claim and lease are one transaction, so there is no hand-off gap to close.',
      tradeoffs:
        'Every worker holds database connections and polls, so the database carries queueing load as well as scheduling load. A burst is buffered in the table, not in a broker, which adds to bloat. Workers are coupled to the database schema.',
    },
  ],

  checks: [
    {
      id: 'job-store',
      title: 'Scheduled jobs are kept in a durable store',
      check: { t: 'count', sel: { kind: ['sql-db', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale:
        "Jobs are due days or months ahead. Timers that exist only in a process's memory are lost on the next restart.",
    },
    {
      id: 'scheduler-store',
      title: 'Something that schedules or executes is connected to the job store',
      check: { t: 'edge', from: { kind: ['worker', 'service'] }, to: { kind: ['sql-db', 'nosql-db', 'shard'] } },
      severity: 'required',
      rationale: 'Due jobs have to be found in the store and their outcome recorded there.',
    },
    {
      id: 'api-in-front',
      title: 'Job owners reach the job store only through an API',
      check: {
        t: 'all-paths-through',
        from: { kind: 'client' },
        to: { kind: ['sql-db', 'nosql-db', 'shard'] },
        through: { kind: ['service', 'api-gateway'] },
      },
      severity: 'required',
      rationale:
        'Validation, quotas, tenant isolation and target registration live in the API. Without it a tenant can schedule anything against any endpoint.',
    },
    {
      id: 'no-direct-store',
      title: 'Job owners do not write to the job store directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'nosql-db', 'shard', 'replica'] } },
      severity: 'anti-pattern',
      rationale:
        'Shared tables as an integration interface freeze the schema and bypass every policy the service enforces.',
    },
    {
      id: 'workers-redundant',
      title: 'Scheduling and execution run on more than one instance',
      check: { t: 'redundant', sel: { kind: 'worker' } },
      severity: 'recommended',
      rationale:
        'A single scheduler or worker is a single point of failure, and the hard parts of this problem (claims, leases) only appear once there are several.',
    },
    {
      id: 'store-redundant',
      title: 'The job store has a standby or several nodes',
      check: {
        t: 'any',
        of: [
          { t: 'count', sel: { kind: ['replica', 'shard'] }, min: 1 },
          { t: 'redundant', sel: { kind: 'sql-db' } },
          { t: 'redundant', sel: { kind: 'nosql-db' } },
        ],
      },
      severity: 'recommended',
      rationale:
        'Every firing decision goes through the store. Without a standby, its loss stops all jobs and loses acknowledged ones.',
    },
    {
      id: 'handoff-buffer',
      title: 'A queue separates finding due jobs from running them',
      check: { t: 'count', sel: { kind: ['rabbitmq', 'kafka', 'redis'] }, min: 1 },
      severity: 'recommended',
      rationale:
        'A buffer absorbs round-time bursts and keeps slow handlers from stalling the schedulers. Workers that claim runs straight from the database are a sound alternative at lower volume.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'A scheduler that stops firing produces no errors, only silence. Someone outside it has to notice.',
    },
  ],

  injections: [
    {
      id: 'store-failover',
      kind: 'db-primary-failure',
      narrative:
        'At 23:59 UTC the primary of the job store fails. A standby is promoted after 90 seconds. In the meantime the 2 million midnight jobs became due, and about 2,000 runs were in progress on workers when the primary disappeared.',
      ask: 'What happens to the jobs that became due during the outage, to the runs in flight, and to work acknowledged just before the failure? Describe what your design does in the first minutes on the new primary.',
      reference:
        "**During the outage** nothing can be claimed, so nothing fires. That is intended: every firing decision passes through one consistent store, so jobs are late instead of duplicated or lost. Schedulers retry with backoff and the API answers 503.\n\n**Runs in flight** keep executing, but workers can neither heartbeat nor record completion. They must keep the outcome and retry the write. Meanwhile their leases expire. If the reaper runs as soon as the new primary is up, it requeues about 2,000 runs that have in fact finished or are still running: a wave of duplicates. Give the reaper a **grace period** after a failover, long enough for live workers to report, and accept a completion as long as the run is still at that worker's attempt.\n\n**The backlog:** at promotion more than 2 million jobs are overdue. They are late, not misfired, unless a job's own deadline says otherwise. Drain them through the normal path at a bounded rate, so that recovery does not stampede the handlers or the fresh primary.\n\n**Lost writes**, if replication was asynchronous: a recorded completion or a recorded claim that is missing on the new primary leads to a second invocation, which the handler absorbs because the run id is derived from job id and scheduled time and is therefore the same again. A *job creation* that was acknowledged and is now missing is a silent loss, and only **synchronous replication** prevents it.",
      rubric: [
        {
          id: 'late-not-dup',
          text: 'States that nothing fires during the outage and that this is a deliberate choice',
          weight: 2,
          level: 'must',
        },
        {
          id: 'in-flight',
          text: 'Handles in-flight runs: workers retry the completion write and the reaper waits before requeuing',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'backlog',
          text: 'Drains the overdue backlog at a controlled rate and applies per-job deadlines',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lost-writes',
          text: 'Works out what asynchronous replication loses and why deterministic run ids and synchronous commit matter',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Let schedulers fire from a local cache of upcoming jobs while the store is down',
          why: 'Nothing records those firings. After recovery the store fires the same occurrences again, and two schedulers with the same cache both fire them. It trades late for duplicated and unaudited.',
        },
        {
          text: 'Requeue every run with an expired lease as soon as the new primary is up',
          why: 'Leases expired because heartbeats could not be written, not because workers died. Most of those runs are done or still running.',
        },
        {
          text: 'Dispatch the whole backlog at full speed to catch up',
          why: 'Two million simultaneous invocations overload handlers and the new primary, and the resulting timeouts create retries on top.',
        },
      ],
      studio: {
        initialState:
          'The base design: three schedulers claim due jobs from a PostgreSQL primary with a synchronous standby and publish run ids to a work queue; about 270 dispatch workers, scaled up on schedule for midnight, lease runs, invoke handlers and heartbeat every 10 seconds against leases of 60 seconds.',
        trigger:
          'At 23:59 UTC the primary fails. Promotion of the standby takes 90 seconds, across the start of the midnight burst of 2 million due jobs.',
        symptoms:
          '- Claim transactions fail; the scheduling delay of every job grows by the second.\n- Workers holding about 2,000 runs cannot write heartbeats or completions and keep retrying.\n- The API answers 503 to job owners.\n- After promotion: more than 2 million overdue jobs, and about 2,000 runs whose leases expired during the outage.',
        components: [
          'Job store primary',
          'Synchronous standby',
          'Schedulers',
          'Reaper',
          'Dispatch workers',
          'Job handlers',
        ],
        reasoning:
          'Competing explanations for the expired leases: dead workers, or live workers that could not write. During a store outage the second is far more likely, so expiry alone is not evidence of death. The invariants that must survive are "an occurrence is recorded at most once" (the unique run key, unaffected) and "only the current lease holder changes a run" (the attempt check, unaffected). What the outage threatens is timeliness, and a duplicate wave if the reaper acts on expiry immediately.',
        mitigation:
          "Hold the reaper for a grace period after promotion so live workers can record outcomes; accept a completion whose attempt still matches. Drain the overdue backlog through the normal claim path at a bounded rate and apply each job's deadline. Watch scheduling delay, lease expirations and rejected stale completions while it drains.",
        correction:
          "Make the reaper's grace period depend on store availability rather than wall time since expiry. Keep synchronous replication for job creation, and rehearse a failover at a busy minute to measure the real drain time.",
        tradeoffs:
          'A grace period delays recovery of runs whose workers really did die. A slower drain keeps handlers and the new primary healthy but makes the midnight jobs later. Synchronous replication adds commit latency to every write in exchange for not losing acknowledged jobs.',
      },
    },
    {
      id: 'two-owners',
      kind: 'network-partition',
      narrative:
        "To scale past one database, the team moved to partitioned ownership. Jobs are hashed into 256 shards, and each scheduler holds time-based leases on some shards in a coordination service. An owner preloads the next minute of its shards into memory and publishes due runs straight to the queue. A network partition now cuts scheduler A off from the coordination service, but not from the queue. A's lease on shard 17 expires and scheduler B acquires it. A has not noticed yet. For about 20 seconds both fire the jobs of shard 17.",
      ask: 'Which mechanism stops this from becoming duplicate executions, and where does that mechanism have to live? Change the design accordingly.',
      reference:
        'A time-based lease cannot guarantee a single owner. The holder decides "I still own this" from its own clock, and any pause between that check and the action it guards makes the check worthless. The decision has to be made by **the resource being written to**, not by the writer.\n\n- **Fencing.** Each lease grant carries an epoch that only increases. Every write an owner makes to the job store includes its epoch, and the store rejects a write whose epoch is lower than the highest it has seen for that shard. After B\'s first write, A\'s writes fail.\n- **But here A publishes straight to the queue, which checks nothing.** So a firing must first pass through a store that can refuse it: insert the run under its unique key `(job_id, scheduled_for)`, with the epoch condition, and publish **only if that insert succeeded**. Preloading into memory is a fine optimisation. Deciding to fire from memory alone is the bug.\n- **Two more layers** remain necessary, because a publish can also be retried: workers lease a run with a conditional update, so a second delivery finds it taken, and handlers deduplicate on the run id.\n- **Self-fencing:** A should stop firing when it has not renewed its lease by a deadline well before expiry. That shrinks the overlap. It cannot remove it.',
      rubric: [
        {
          id: 'lease-limits',
          text: 'Explains why lease timing alone cannot exclude two owners',
          weight: 2,
          level: 'must',
        },
        {
          id: 'store-check',
          text: 'Puts the check in the store: a unique run key or a fencing epoch verified on write',
          weight: 3,
          level: 'must',
        },
        {
          id: 'record-then-publish',
          text: 'Notices that publishing from memory bypasses every check, and records the run before publishing',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'layers',
          text: 'Keeps conditional worker leases and idempotent handlers as further layers',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'self-fence',
          text: 'Adds self-fencing and states that it only narrows the window',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Shorten the lease so the overlap is smaller',
          why: 'The overlap never reaches zero, and short leases cause needless ownership changes on every brief hiccup.',
        },
        {
          text: 'Synchronise clocks more tightly and trust lease expiry',
          why: 'A process pause between checking the lease and acting on it is not a clock synchronisation problem.',
        },
        {
          text: 'Take a distributed lock around each firing',
          why: 'A lock with a timeout is the same lease problem again, unless the resource it protects verifies a fencing token.',
        },
      ],
      studio: {
        initialState:
          'Partitioned ownership: 256 shards, each owned through a time-based lease in a coordination service. An owner preloads the next minute of its shards into memory and publishes due runs directly to the queue.',
        trigger:
          "A network partition separates scheduler A from the coordination service but not from the queue. A's lease on shard 17 expires and scheduler B acquires it. A has not noticed.",
        symptoms:
          '- Handler owners report the same run id invoked twice for jobs of shard 17.\n- The queue receives two messages per occurrence for about 20 seconds.\n- No error is logged anywhere: both schedulers believe they are the owner.',
        components: [
          'Coordination service',
          'Scheduler A (stale owner)',
          'Scheduler B (new owner)',
          'Work queue',
          'Job store',
          'Job handlers',
        ],
        reasoning:
          "Hypotheses: a retrying publisher, a broker redelivery, or two owners. Duplicates limited to one shard, with two different publishers in the message metadata, point at two owners. A lease decided by the holder's own clock cannot exclude this; only a check at the resource can. Here the resource A writes to is the queue, which checks nothing.",
        mitigation:
          'Make every firing pass through the job store first: insert the run under its unique key with the shard epoch as a condition, and publish only if the insert succeeded. Until that ships, stop publishing from memory and fall back to claiming from the store.',
        correction:
          'Fencing epochs on every write to the job store, workers that lease runs with conditional updates, handlers that deduplicate on the run id, and self-fencing that stops a scheduler from firing when it has not renewed its lease well before expiry.',
        tradeoffs:
          'Recording before publishing adds a write per firing and puts the store back on the hot path that partitioned ownership was meant to relieve. Self-fencing narrows the overlap but makes ownership changes more frequent under brief network hiccups.',
      },
    },
    {
      id: 'slow-handler',
      kind: 'slow-downstream',
      narrative:
        "One team's report handler normally answers in 200 ms. Its database is overloaded and calls now take 30 seconds. That team owns 15% of all runs. Within minutes, scheduling delay rises for every tenant.",
      ask: "Explain why other tenants are affected. Change the design so that one slow handler cannot delay unrelated jobs, and say what happens to the slow team's jobs in the meantime.",
      reference:
        "The coupling is the shared pool of worker slots behind one first-in, first-out queue. At the average rate the slow team produces about 174 runs per second. At 30 seconds each, that is about 5,200 calls in flight, more than twice the 2,350 slots of the normal fleet of 47 workers. Every slot ends up waiting on that one handler and all other runs queue behind them. Retries after timeouts add still more calls to a handler that is already overloaded.\n\n- **Timeouts** per job, so that a slot is not held indefinitely. The timeout bounds the run; the lease, renewed by heartbeats, only detects a dead worker.\n- **A concurrency limit per target** (a bulkhead). Only N calls to one target may be in flight. The rest wait in that tenant's own lane, through per-tenant queues or a semaphore with delayed requeue, and do not occupy shared slots.\n- **A circuit breaker per target.** After sustained timeouts, stop calling, defer that target's runs with backoff and jitter, and probe for recovery. This also protects the struggling handler.\n- **Asynchronous completion** for long work: the handler accepts with 202 and reports back, which frees the slot.\n\nThe slow team's jobs are late, and their own policies decide the rest. With overlap set to skip, a job that fires every minute does not pile up thirty copies. The owner is alerted.",
      rubric: [
        {
          id: 'coupling',
          text: 'Identifies shared worker slots and a common queue as the coupling, ideally with numbers',
          weight: 2,
          level: 'must',
        },
        {
          id: 'bulkhead',
          text: 'Limits concurrency per target or gives tenants separate lanes',
          weight: 3,
          level: 'must',
        },
        {
          id: 'breaker',
          text: 'Adds timeouts and a per-target circuit breaker with backoff to stop retry amplification',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'policies',
          text: "Applies overlap and misfire policies to the slow tenant's backlog",
          weight: 2,
          level: 'senior',
        },
        { id: 'async', text: 'Offers asynchronous completion for long-running handlers', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        {
          text: 'Scale out the dispatch workers',
          why: 'New slots fill with more calls to the same handler, which is already overloaded. Other tenants gain a few minutes at best.',
        },
        {
          text: 'Retry timed-out calls immediately so the jobs are not late',
          why: 'The first call may still be running, so this produces concurrent duplicates and a retry storm against the slow handler.',
        },
        {
          text: 'Lengthen all leases so slow runs are not reaped',
          why: 'It hides the problem and delays the detection of dead workers for every tenant.',
        },
      ],
      studio: {
        initialState:
          "One FIFO work queue feeds a shared pool of 47 workers with 50 call slots each. The report team's handler normally answers in 200 ms and owns 15% of all runs.",
        trigger: "The report team's database is overloaded and its handler now takes 30 seconds per call.",
        symptoms:
          '- Scheduling delay rises for every tenant within minutes.\n- Worker slot utilisation reaches 100%, almost all of it on one target.\n- Timeouts and retries against that target climb; other handlers are idle.',
        components: ['Work queue', 'Dispatch workers', 'Report handler', 'Other handlers', 'Reaper'],
        reasoning:
          'Shared slots behind one queue couple every tenant to the slowest target: about 174 runs per second at 30 seconds each need about 5,200 slots, more than the 2,350 available. A scheduler fault would raise delay evenly; delay concentrated on slot occupancy by one target points at the handler, and retries are amplifying it.',
        mitigation:
          "Cap in-flight calls per target, move the excess into that tenant's own lane, open a circuit breaker on sustained timeouts, and stop immediate retries. Tell the owning team.",
        correction:
          'Per-target concurrency limits and timeouts as defaults, asynchronous completion for long work, and per-tenant scheduling delay on the dashboard so the next slow target is spotted by its owner first.',
        tradeoffs:
          "Bulkheads reserve capacity that may sit idle, and a breaker makes the slow team's jobs later still. Per-tenant lanes add queues to operate.",
      },
    },
    {
      id: 'ran-not-recorded',
      kind: 'processed-not-committed',
      narrative:
        'A worker invokes the billing team\'s handler for the run "monthly-invoice-8841, scheduled for 2027-01-01T00:00Z". The handler creates the invoice, charges the customer and returns 200. Before the worker records the completion, its node is terminated. Sixty seconds after its last heartbeat the lease expires and the run is dispatched again.',
      ask: 'Can the scheduler prevent the second invocation? If not, what exactly prevents the second charge, and what must the scheduler guarantee for that to work?',
      reference:
        'The scheduler cannot prevent it. Invoking the handler and recording the outcome are two actions in two systems, and no atomic operation spans them. From the job store\'s point of view, a worker that died after the call looks exactly like one that died before it. The only choices are to deliver again (at-least-once) or not (at-most-once). Exactly-once execution is not on offer; an exactly-once **effect** is.\n\n**What prevents the second charge:**\n\n- The handler deduplicates **in the same database transaction** as its effect: it inserts the run id under a unique key together with the invoice, or the invoice itself is unique per job and period. The second invocation hits the constraint and returns the stored result as a success.\n- For the charge at an external payment provider, the handler passes an idempotency key derived from the run id, so a repeated call cannot charge twice.\n\n**What the scheduler must guarantee:**\n\n- The run id is **stable**: job id plus scheduled time, the same for every attempt and after any failover. The attempt number is a separate field.\n- It keeps delivering until it has an explicit outcome.\n\n**Options and mitigations:**\n\n- At-most-once as a per-job setting for handlers that cannot be made idempotent. A crash then loses the run, and it must be surfaced as "outcome unknown" for manual reconciliation.\n- Graceful shutdown makes the case rarer: on a termination signal a worker stops taking runs and records the ones in flight. It cannot make it impossible.',
      rubric: [
        {
          id: 'impossible',
          text: 'States that the scheduler cannot make execution exactly-once, and why',
          weight: 3,
          level: 'must',
        },
        {
          id: 'handler-dedupe',
          text: 'Deduplicates in the handler, atomically with the side effect',
          weight: 3,
          level: 'must',
        },
        {
          id: 'stable-id',
          text: 'Requires a run id that is stable across attempts and failovers',
          weight: 2,
          level: 'senior',
        },
        { id: 'downstream-key', text: 'Passes an idempotency key on to external systems', weight: 1, level: 'senior' },
        {
          id: 'at-most-once',
          text: 'Offers at-most-once as an explicit choice with visible unknown outcomes',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Record every run as completed before invoking the handler',
          why: 'Every worker crash then becomes a silently skipped job. At-most-once has to be a deliberate per-job choice, not the default.',
        },
        {
          text: 'Have the worker check a "done" flag that the handler sets in Redis',
          why: "The flag is not atomic with the invoice either. The same gap now sits between the handler's database and Redis.",
        },
        {
          text: 'Wrap the handler call and the completion write in a distributed transaction',
          why: "The side effects include an external payment provider that cannot take part, and the scheduler would become a transaction coordinator for every team's database.",
        },
      ],
      studio: {
        initialState:
          'A worker has leased the run "monthly-invoice-8841, scheduled for 2027-01-01T00:00Z" at attempt 1 and invoked the billing handler, which creates an invoice and charges the customer.',
        trigger: "The handler returns 200 and the worker's node is terminated before the completion is written.",
        symptoms:
          '- The run stays `running`; 60 seconds after the last heartbeat its lease expires and it is dispatched at attempt 2.\n- The billing handler receives the same run id a second time.',
        components: ['Dispatch worker', 'Job store', 'Reaper', 'Billing handler', 'Payment provider'],
        reasoning:
          'From the job store, a worker that died after the call is indistinguishable from one that died before it. No scheduler mechanism can tell them apart, so the second invocation is correct behaviour for at-least-once delivery. The invariant that prevents a second charge lives in the handler: the run id recorded in the same transaction as the invoice, and an idempotency key derived from it at the provider.',
        mitigation:
          'Confirm the billing handler deduplicates on the run id; if it does not, switch that job to at-most-once and surface unknown outcomes for manual reconciliation until it does.',
        correction:
          'Make "deduplicates on the run id" part of the handler contract and test it with an injected crash between effect and acknowledgement. Graceful shutdown makes the case rarer, not impossible.',
        tradeoffs:
          'At-most-once removes duplicates by accepting silent misses. Requiring idempotent handlers moves work to every owning team, which is the real cost of a shared scheduler.',
      },
    },
    {
      id: 'cron-cutover',
      kind: 'partial-deployment',
      narrative:
        'The payments team is moving 4,000 jobs from its own cron hosts to the shared scheduler. The plan creates each job in the scheduler as paused; one deploy then removes the crontab entries and activates the jobs. The deploy reaches two of the three cron hosts; the third is skipped because it was being patched. That night the 02:00 settlement jobs run twice: once from the scheduler, once from the remaining cron host.',
      ask: 'Why did both systems fire, and what should the migration have guaranteed? Describe a cutover that moves ownership one job at a time, how you would verify it, when you would stop, and what rollback can and cannot undo.',
      reference:
        "The migration created a period in which two independent systems owned the same job, and its safety depended on a deploy reaching every host. Nothing checked that **exactly one system owns a job at any moment**.\n\n**A safer cutover:**\n\n- **One ownership record per job**, in the scheduler's store: `owner = cron | scheduler`. Both systems read it before firing: the cron wrapper exits when it is not the owner, and the scheduler skips jobs it does not own. Removing crontab entries becomes tidying, not the safety mechanism. The wrapper is itself a change to every cron host, so it is rolled out first and every host reports its version **before** any job is created in the scheduler. When the wrapper cannot read the ownership record it does not fire and raises an alert: for settlements the failure is then lateness, not a double run.\n- **Shadow first:** the scheduler computes and logs its firings for migrated jobs without invoking anything, and the logs are compared with cron's actual runs for a week, including a month end and a clock change.\n- **Flip ownership in small batches**, lowest risk first, with the same **run id** on both sides (job id plus scheduled time) so that a handler that is called twice during the switch deduplicates.\n- **Verify** with per-job comparisons: every scheduled occurrence fired exactly once, from the expected owner. **Stop** when a batch shows a missed or doubled occurrence, or when scheduling delay exceeds its objective.\n- **Rollback** is flipping the record back. It cannot undo a side effect that already ran twice: a doubled settlement needs reconciliation in the payments system.\n\nThis is the same rule as fencing: the thing that acts must check a record of who owns the work, rather than trusting that the old owner has stopped.",
      rubric: [
        {
          id: 'dual-owner',
          text: 'Identifies the period in which two systems owned the same job as the cause, not the missed host',
          weight: 3,
          level: 'must',
        },
        {
          id: 'ownership-record',
          text: 'Introduces one ownership record per job that both systems check before firing',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'shadow-verify',
          text: 'Verifies with a shadow period and per-occurrence comparison before switching, and defines stop criteria',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'stable-id-across',
          text: 'Keeps the run id identical across the old and new system so handlers absorb duplicates during the switch',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'rollback-limits',
          text: 'States that rolling back ownership does not undo side effects that already happened, and names the reconciliation',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Remove the crontab entries first, then create the jobs in the scheduler',
          why: 'It swaps duplicates for misses: any job whose creation fails or lags is silently not run, which is worse for settlements.',
        },
        {
          text: 'Do the whole migration in one deploy at a quiet time',
          why: 'A deploy that partly fails is exactly what happened here. One switch for 4,000 jobs also gives no chance to compare and stop early.',
        },
        {
          text: 'Rely on the handlers being idempotent and skip the ownership record',
          why: "Old cron jobs did not carry the scheduler's run id, so the handlers cannot recognise the duplicate. Idempotency needs the same key from both sides.",
        },
      ],
      studio: {
        initialState:
          'Payments jobs run from crontabs on three hosts. The shared scheduler is live for other teams. Migrated jobs have been created in the scheduler as paused; the deploy that removes the crontab entries also activates them.',
        trigger:
          'The deploy that removes crontab entries reaches two of three hosts, and the jobs are activated anyway.',
        symptoms:
          "- Settlement handlers receive two calls for the 02:00 occurrence, with different identifiers.\n- The payments ledger shows doubled settlement batches for some merchants.\n- The scheduler's own metrics are healthy: every run succeeded once.",
        components: ['Cron hosts', 'Deploy pipeline', 'Shared scheduler', 'Settlement handlers', 'Payments ledger'],
        reasoning:
          'Healthy scheduler metrics with doubled effects point outside the scheduler. Two identifiers for one occurrence show two independent firers. The invariant "exactly one owner per job" had no enforcing mechanism; it depended on a deploy reaching every host.',
        mitigation:
          'Disable the remaining crontab immediately, mark the affected occurrences, and start reconciliation of the doubled settlements with the payments team before the next run.',
        correction:
          'An ownership record per job checked by both firers, a shadow comparison period, batch cutover with stop criteria, and a run id shared by both systems.',
        tradeoffs:
          "The ownership check adds a dependency from the old cron wrapper to the scheduler's store during migration. A wrapper that cannot reach the store does not fire, so cron jobs are late during a store outage. Shadowing and batching make the migration take weeks instead of one evening.",
      },
    },
  ],

  followUps: [
    {
      prompt:
        'A job is scheduled for 02:30 every day in the Europe/Berlin time zone. What happens on the two days a year when the clocks change, and how do you store the schedule?',
      difficulty: 'advanced',
      keyPoints: [
        'Store the cron expression and an IANA zone name, never a fixed UTC offset; compute the next occurrence in local time and persist it as a UTC instant',
        'In spring 02:30 does not exist: define and document a rule (fire at the next valid instant, or skip)',
        'In autumn 02:30 occurs twice: fire once, and make the run id unambiguous for that day',
        'Materialise only the next occurrence, because time zone rules change and precomputed future instants would go stale',
      ],
    },
    {
      prompt:
        'The team wants to replace polling with in-memory timers so that jobs fire with millisecond precision. What is gained, and what has to be rebuilt?',
      difficulty: 'expert',
      keyPoints: [
        'Gained: no polling interval and less idle query load; a timing wheel fires large numbers of timers cheaply',
        'Memory is not durable, so the store remains the source of truth and timers must be reloadable after a crash; only a short window ahead is held in memory',
        'Someone must own each timer: partitioned ownership with leases, and fencing checked by the store before any firing takes effect',
        'Cancelling or updating a job that is already loaded needs a path to the owner, or a check against the store at fire time',
        'End-to-end precision is still bounded by the queue and the handler, so a hybrid (store beyond the next minute, timers within it) usually suffices',
      ],
    },
    {
      prompt:
        "Before launch, an operations lead asks you to walk through the scheduler's operational readiness. Answer the questions they will ask.",
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means scheduling delay within objective, no overdue jobs beyond a threshold, and an externally checked canary that fires every minute; the scheduler cannot report its own silence',
        'Safe to degrade: lateness for low-priority jobs, catch-up rate after downtime, run history queries; never violated: an occurrence recorded twice, an acknowledged job lost, a stale worker changing a run',
        'Most important failures: job store unavailable (everything late), a slow handler starving shared slots, duplicate firing from ownership bugs, misfire backlog after downtime',
        'Access: tenants manage only their own jobs and registered targets; changing or cancelling a job is audited; payloads are encrypted and kept out of logs',
        'Recovery: synchronous standby for acknowledged jobs, point-in-time recovery for the store, and a replay path for dead runs with the same run id',
        'Rollout: schema changes expand and contract while schedulers of two versions run; new scheduling logic is shadowed against the old before it fires anything',
        'Cost is dominated by capacity sized for the round-time bursts and by run history; the assumption that would change the architecture is a run volume beyond what one primary can claim',
      ],
    },
    {
      prompt:
        'Leadership wants to move from the database-polling design to partitioned ownership next quarter. How would you migrate without firing anything twice or missing anything, and how would you know when to stop?',
      difficulty: 'expert',
      keyPoints: [
        'Ownership moves per shard, recorded with an epoch, and both the old pollers and the new owners check it before claiming; never a period with two unchecked owners',
        'The run key (job id, scheduled time) stays the same in both designs, so a duplicate during the switch collides in the store and the handler deduplicates',
        "Shadow the new owners first: they compute firings and compare with the pollers' actual runs over busy minutes, a clock change and a failover",
        'Stop criteria: any doubled or missed occurrence, scheduling delay above objective, or rejected stale writes above a threshold; rollback is moving the shard back, which cannot undo effects already performed',
        'Question whether the migration is needed at all: batching claims and spreading bursts may keep the simpler design sufficient for years',
      ],
    },
  ],
  references: [
    {
      title: 'PostgreSQL documentation: SELECT, the locking clause (FOR UPDATE, SKIP LOCKED)',
      url: 'https://www.postgresql.org/docs/current/sql-select.html',
      kind: 'official',
    },
    {
      title: 'Martin Kleppmann, Designing Data-Intensive Applications',
      kind: 'book',
      locator: 'Chapter 8, "The Truth Is Defined by the Majority" (leases and fencing tokens)',
    },
    {
      title: 'Martin Kleppmann: How to do distributed locking',
      url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html',
      kind: 'article',
    },
    {
      title: 'Kubernetes documentation: CronJob (concurrency policy, starting deadline, time zones)',
      url: 'https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/',
      kind: 'official',
    },
    { title: 'Varghese and Lauck: Hashed and Hierarchical Timing Wheels', kind: 'paper', locator: 'ACM SOSP 1987' },
  ],
  studio: {
    statements: [
      {
        id: 'fire-due',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Fire every occurrence of a one-off or recurring job at or shortly after its due time by calling its registered target with a run id that is stable across retries.',
      },
      {
        id: 'at-least-once',
        kind: 'requirement',
        category: 'consistency',
        text: 'An acknowledged job is never silently dropped. Duplicate invocations are possible and recognisable by the run id.',
      },
      {
        id: 'late-not-duplicated',
        kind: 'requirement',
        category: 'availability',
        text: 'When the job store is unavailable, jobs are late rather than lost or duplicated.',
      },
      {
        id: 'tenant-isolation',
        kind: 'requirement',
        category: 'security',
        text: "A team sees and changes only its own jobs, and one team's slow or failing handler does not delay other teams' jobs.",
      },
      {
        id: 'no-workflows',
        kind: 'exclusion',
        category: 'behaviour',
        text: "Dependencies between jobs, workflows and running tenants' code on the platform are out of scope.",
      },
      {
        id: 'volume',
        kind: 'assumption',
        category: 'traffic',
        text: '20 million stored jobs, 100 million runs per day, and 2 million jobs due at exactly 00:00 UTC that should all start within 5 minutes.',
      },
      {
        id: 'handler-duration',
        kind: 'assumption',
        category: 'latency',
        text: 'Handler calls take about 2 seconds on average, with a long tail of calls that take minutes.',
      },
      {
        id: 'precision-unclear',
        kind: 'assumption',
        category: 'latency',
        text: 'Unresolved: the job owners have not said what "on time" means. The working assumption is seconds (99% of runs within a few seconds). If some owners need sub-second precision, the choice between polling and in-memory timers has to be revisited.',
      },
      {
        id: 'handlers-idempotent',
        kind: 'assumption',
        category: 'consistency',
        text: "Unresolved: it is not known whether every team's handler can deduplicate on the run id. Some legacy handlers may not be able to; their jobs would need an at-most-once policy (see the injection about a run that ran but was not recorded).",
      },
      {
        id: 'own-infrastructure',
        kind: 'constraint',
        category: 'compliance',
        text: "The service runs inside the company's own infrastructure. The platform team already operates PostgreSQL and a message broker; reusing them is preferred, not required.",
      },
    ],
    invariants: [
      'An occurrence is recorded at most once. The unique key on `runs(job_id, scheduled_for)` rejects a second claim of the same occurrence, whatever the schedulers believe about ownership.',
      'An acknowledged job is never lost. Creation is acknowledged only after it commits on the primary and its synchronous standby, and a claimed run stays `queued` in the store until a worker leases it, so the republish sweep recovers any hand-off lost between commit and publish.',
      "Only the current lease holder can change a run. Heartbeats and completions are conditional updates on the run's current attempt number, which acts as the fencing token, and on its status (`WHERE id = r AND attempt = n AND status = 'running'`), and the job store applies the condition, so a stale worker's write affects no rows.",
      "Due times and lease expiry are judged by one clock, the job store's, never by the clock of a scheduler or a worker. In PostgreSQL `now()` is the transaction's start time, which is adequate for short claim transactions; after a failover the new primary's clock takes over, and the reaper's grace period also covers the skew between the two.",
      'Every run reaches a terminal state in finite time: each attempt has its own timeout (the lease is only a liveness window renewed by heartbeats; without heartbeats the timeout must be shorter than the lease), retries are bounded, and the reaper moves expired leases on to the next attempt or to dead.',
      "A handler's side effect happens once per run id only when the handler records the run id atomically with the effect for local effects, and passes an idempotency key derived from the run id to any external system. The scheduler's part is to keep the run id identical across attempts, failovers and migrations.",
    ],
    workflows: [
      {
        title: 'Claiming and dispatching a due occurrence',
        steps: [
          'A scheduler opens a transaction and selects up to 500 active jobs whose `next_fire_at` has passed, ordered by due time, with `FOR UPDATE SKIP LOCKED`. Rows locked by another scheduler are skipped, which is acceptable here because the next poll picks them up.',
          "For each job it inserts a run keyed by `(job_id, scheduled_for)` as `queued` and advances `next_fire_at` to the next occurrence, computed in the job's time zone and stored in UTC, then commits.",
          'After the commit it publishes the run ids to the work queue. A run still `queued` after a threshold is published again by the republish sweep.',
          'A dispatch worker takes a message and leases the run with a conditional update from `queued` to `running` that increments the attempt and sets the expiry from the database clock. No rows affected means another worker has it, and the message is acknowledged and dropped.',
          'The worker invokes the handler with the run id and attempt number and heartbeats while it waits, each heartbeat conditional on its attempt.',
          'It records the outcome with a conditional update on its attempt, then acknowledges the message.',
        ],
      },
      {
        title: 'A stale worker resumes after another worker took the run',
        steps: [
          'Worker W1 leases run r at attempt 3 with a 60-second lease, renewed by a heartbeat every 10 seconds, and calls the handler.',
          "W1's process stops, just after a heartbeat, for 90 seconds in a long garbage collection pause, so its heartbeats stop.",
          '60 seconds after the last heartbeat the lease expires. The reaper returns r to `queued` and republishes it, and worker W2 leases it with a conditional update that moves the attempt to 4.',
          'W2 calls the handler with the same run id. The handler finds the run id unrecorded, performs the effect and records the run id in the same transaction.',
          "W1 resumes, still believing it holds the lease. Its completion is `UPDATE runs SET status = 'succeeded' WHERE id = r AND attempt = 3 AND status = 'running'`, which affects no rows, so W1 discards its result and the rejected stale completion is counted.",
          "If W1 calls the handler again after W2, the handler sees the run id already recorded and returns the stored result. The attempt check fenced the scheduler's records, and the handler's deduplication on the run id absorbed the duplicate effect: each store W1 could write to needed its own protection.",
        ],
      },
      {
        title: 'Worker death, retries and the dead-letter path',
        steps: [
          'A worker dies in the middle of a run and its heartbeats stop.',
          'After the lease expires, and after a grace period if the store has just recovered, the reaper returns the run to `queued`, due again after an exponential backoff with jitter; the next lease increments the attempt.',
          'A handler that answers with a 4xx status marks the run failed permanently and it is not retried, except 408 and 429, which retry and honour Retry-After.',
          'After the last attempt the run becomes `dead`, the owning team is notified, and the run appears in a dead-letter view.',
          'An operator who has fixed the cause replays the run with the same run id, so a handler that partly succeeded earlier deduplicates.',
        ],
      },
      {
        title: 'Recovering firings missed during downtime',
        steps: [
          'After an outage the schedulers find active jobs whose `next_fire_at` is well in the past.',
          "Each job's misfire policy decides: fire once now, skip to the next occurrence, or fire each missed occurrence up to a cap.",
          'Catch-up runs go through the normal claim path at a bounded rate, so the handlers and a freshly promoted primary are not stampeded.',
          'Jobs with their own deadline that has passed are recorded as skipped and reported to their owners.',
        ],
      },
    ],
    decisions: [
      {
        id: 'ownership-enforcement',
        topic: 'How scheduling work is shared among instances, and where ownership is enforced',
        considerations:
          'The forces are several scheduler instances for availability and scale, process pauses and partitions that make any instance believe something stale, and a requirement to be late rather than duplicated.\n\nAlternatives a sound record weighs:\n\n- **The database arbitrates every claim** (`SKIP LOCKED`, unique run key). No leader and no ownership protocol; the store is the throughput ceiling.\n- **Partitioned ownership with leases** from a coordination service and fencing epochs checked by the store. Scales further and allows in-memory timers; every write path needs the epoch check, and a coordination service joins the firing path.\n- **A single elected leader** that fires everything. Simple to reason about while it works; leader election is itself a lease, so a stale leader still needs fencing, and one instance caps throughput.\n\nA distributed lock or lease alone never makes execution safe: the resource being written must reject the stale holder. The record should name that resource for every write a holder makes.\n\n**Reversibility:** moving from database arbitration to partitioned ownership is a migration of its own; going back is easier. **Validate** with injected pauses longer than the lease in a test environment, counting rejected stale writes. **Reconsider** when claim latency or store CPU limits throughput at the burst despite batching.',
        rubric: [
          {
            id: 'names-enforcer',
            text: "Names the component that rejects a stale owner's writes, and does so for every store a holder writes to",
            weight: 3,
            level: 'must',
          },
          {
            id: 'lease-limits',
            text: 'States why a lease or lock alone cannot guarantee a single owner',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'simplest-first',
            text: 'Justifies the chosen model against the stated volume and says what would justify the more complex one',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'claim-and-handoff',
        topic: 'How due runs are claimed and handed to the workers',
        considerations:
          'The forces are a round-time burst about six times the average, a long tail of slow handlers, and the gap between recording a claim and telling a worker about it.\n\nA sound record weighs:\n\n- **The database as the queue:** workers claim runs directly with `SKIP LOCKED`. No hand-off gap, no broker; the burst is buffered in a table that grows bloated, and every worker holds connections.\n- **Schedulers plus a work queue** with per-message acknowledgement. Absorbs the burst and isolates slow handlers better; needs the republish sweep to close the gap between commit and publish.\n- **A log such as Kafka.** High throughput for short uniform jobs; a slow run holds up its partition, and offsets cannot be acknowledged out of order.\n- **Broker-side delays** as the schedule. Cannot query, update or cancel a pending job, and horizons are limited.\n\n**Reversibility:** adding a broker later is straightforward if runs are already recorded in the store first. **Validate** by killing a scheduler between commit and publish and measuring how long the run takes to be picked up. **Reconsider** when the table-as-queue shows bloat or lock contention at the burst.',
        rubric: [
          {
            id: 'gap-closed',
            text: 'Shows how a claim recorded but not yet handed over is never lost',
            weight: 3,
            level: 'must',
          },
          {
            id: 'burst-absorbed',
            text: 'Explains where the burst is buffered and what that costs',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'hol-blocking',
            text: 'Accounts for slow handlers and head-of-line blocking in the chosen hand-off',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'retry-misfire-policy',
        topic: 'Retries, timeouts, misfires, overlap and the dead-letter path',
        considerations:
          'The forces are handlers that fail transiently or permanently, timeouts whose outcome is unknown, downtime that leaves many occurrences overdue, and teams whose needs differ.\n\nA sound record weighs:\n\n- **Retry policy:** bounded attempts with exponential backoff and jitter, permanent failures recognised (4xx) and not retried, and a timeout treated as an unknown outcome.\n- **Misfire policy per job:** fire once, skip, or fire each missed occurrence up to a cap, with catch-up throttled.\n- **Overlap policy per job:** skip, queue or allow when a run is still going.\n- **Dead letters:** what the owner is told, how a run is replayed, and that replay keeps the run id.\n\nOne global policy is simpler to operate; per-job policies match real needs but must have safe defaults. **Validate** with a fault-injection test per policy. **Reconsider** defaults when the dead-letter rate or catch-up storms show they do not fit most jobs.',
        rubric: [
          {
            id: 'unknown-outcome',
            text: 'Treats a timeout as an unknown outcome and bounds retries',
            weight: 2,
            level: 'must',
          },
          {
            id: 'per-job-policies',
            text: 'Offers misfire and overlap as per-job choices with safe defaults',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'replay-safe',
            text: 'Makes dead-letter replay safe by keeping the run id',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'migration-ownership',
        topic: "How existing cron jobs, or the scheduler's own design, are migrated without double or missed firings",
        considerations:
          'The forces are thousands of existing jobs with unknown owners, handlers that may not deduplicate, and the impossibility of switching everything atomically.\n\nA sound record weighs:\n\n- **Big-bang cutover:** fast, and every partial failure becomes a double or missed firing.\n- **Per-job ownership record** checked by both old and new firers, with shadowing and batch switches. Slower, and safe because the firer checks ownership rather than trusting the old system to stop.\n- **Run identity across systems:** whether the old system can be made to send the new run id, so handlers absorb duplicates during the switch.\n\n**Abort criteria** (a doubled or missed occurrence, delay above objective) and the limit of rollback (it cannot undo effects already performed) belong in the record. **Reconsider** the pace when the shadow comparison shows disagreement.',
        rubric: [
          {
            id: 'one-owner',
            text: 'Guarantees exactly one owner per job at any moment through a checked record, not through deploy order',
            weight: 3,
            level: 'must',
          },
          {
            id: 'verify-abort',
            text: 'Defines verification signals and abort criteria for each batch',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'rollback-honest',
            text: 'States what rollback cannot undo and how affected effects are reconciled',
            weight: 2,
            level: 'staff',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-store-decides',
        text: 'The design names the store that decides ownership of an occurrence and of a run, and treats every lease, lock, cache and in-memory timer as an optimisation whose failure causes lateness, a rejected write or at worst a duplicate invocation, never a duplicated scheduler record, and never a duplicate effect when the handler deduplicates on the run id',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-honest-guarantee',
        text: 'The design states at-least-once execution plainly, keeps the run id stable everywhere, and makes handler deduplication an explicit part of the contract',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-burst-sized',
        text: 'Capacity is derived from the round-time burst, and the design flattens or pre-scales for it rather than sizing for the average',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-tenant-isolation',
        text: 'One tenant cannot exhaust shared capacity or reach arbitrary endpoints: registered targets, quotas and per-target concurrency limits',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-silence-detected',
        text: 'The design detects that nothing is firing from outside the scheduler, and counts lease expirations and rejected stale writes as evidence of duplicates',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-simplest',
        text: 'The architecture chosen is the simplest that meets the stated volume, including the midnight burst, and precision; the design justifies that choice against the burst and says which assumption would justify partitioned ownership or in-memory timers',
        weight: 2,
        level: 'staff',
      },
    ],
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references', 'rubric'],
    fingerprint: '5390a68f9fabbc51',
    limitations:
      'Part 7A enrichment. An independent model read the whole design against primary docs (PostgreSQL, Kubernetes CronJob, Kleppmann on fencing, RFC 6585), recomputed the capacity steps and re-checked its fixes. Not verified from a fetched source: SQS delay limit, RabbitMQ TTL details, the DDIA locator. Cross-design pass fixes verified. No human review.',
  },
})
