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
        'Many teams need work to happen later: send a reminder in three days, retry a settlement at 02:00, build a report every Monday at 06:00 in the customer\'s time zone. Today each team runs its own cron hosts and in-process timers. Jobs disappear on restarts and run twice after a failover.\n\nDesign a shared scheduling service for one-off and recurring jobs. It stores tens of millions of scheduled jobs and triggers each one at its due time by calling the service that owns it.',
      prompts: [],
      reference:
        'Storing a job and firing it from one machine is easy. The substance is elsewhere: how due jobs are found among tens of millions without scanning, how several scheduler instances share the work without firing a job twice or not at all, how a crashed worker is detected and its job recovered, what happens to firings that were missed during downtime, and the honest statement that execution is at-least-once, so handlers have to be idempotent.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm with the interviewer before designing.',
      prompts: [
        'What kinds of schedule are supported, and what is a job\'s target?',
        'What happens when a run fails, or is still running when the next one is due?',
        'What happens to firings that were missed while the scheduler was down?',
      ],
      reference:
        '- Create a **one-off** job (fire at an instant) or a **recurring** job (cron expression with a time zone, or a fixed interval), with a target (an HTTP endpoint or a topic) and a payload. Pause, resume, update, cancel.\n- Fire each occurrence at or shortly after its due time by invoking the target with a **stable run id**.\n- On failure, **retry** with backoff up to a limit, then mark the run dead and tell the owner.\n- Per-job policies: a **misfire policy** for occurrences missed during downtime (fire once now, skip, or fire each one), an **overlap policy** for a run that is still going when the next is due (skip, queue or allow), and a timeout.\n- Query job state and run history.\n\nOut of scope unless asked: dependencies between jobs (workflows), running tenants\' code on the platform, sub-second precision.',
      rubric: [
        { id: 'schedules', text: 'Covers one-off and recurring schedules, including the time zone of a cron expression', weight: 2, level: 'must' },
        { id: 'retries', text: 'Specifies retry behaviour and a terminal state for runs that keep failing', weight: 2, level: 'must' },
        { id: 'policies', text: 'Raises misfire and overlap policies as per-job choices', weight: 2, level: 'senior' },
        { id: 'scope', text: 'Excludes workflows and arbitrary code execution explicitly', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements. Be precise about the delivery guarantee and about what "on time" means.',
      prompts: [
        'How late may a job start, normally and during a spike?',
        'Which delivery guarantee do you promise to job owners?',
        'When the job store is unavailable, which is preferable: late, lost or duplicated?',
      ],
      reference:
        '- **Timeliness:** 99% of runs start within a few seconds of their due time under normal load, and within 5 minutes during the known spikes at round times.\n- **Delivery:** at-least-once. An acknowledged job is never silently dropped. Duplicate invocations are possible, rare, and recognisable by the run id.\n- **Durability:** an acknowledged job survives the loss of any single node.\n- **Failure preference:** when the job store is unreachable, jobs are **late**, not lost and not duplicated.\n- **Scale:** 20 million stored jobs and 100 million runs per day, with bursts at the top of the hour and at midnight.\n- **Isolation:** one team\'s slow or failing handler does not delay other teams\' jobs.',
      rubric: [
        { id: 'timeliness', text: 'Defines lateness as a measurable objective, separately for normal load and spikes', weight: 2, level: 'must' },
        { id: 'guarantee', text: 'Promises at-least-once and says that duplicates are possible', weight: 3, level: 'must' },
        { id: 'preference', text: 'States the preferred failure outcome (late over lost or duplicated)', weight: 2, level: 'senior' },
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
        { id: 'bursty', text: 'Identifies round-time bursts as the sizing case, not the average', weight: 2, level: 'must' },
        { id: 'writes', text: 'Counts several store writes per run and calls the store write-heavy', weight: 2, level: 'senior' },
        { id: 'cold', text: 'Notes that almost all jobs are cold and that lookup by due time is the critical access path', weight: 2, level: 'must' },
      ],
    },
    capacity: {
      brief: 'Estimate dispatch rates, the worker fleet, lease traffic and history storage. Work through the steps below.',
      prompts: ['What do the numbers say about the job store, and about how to size workers?'],
      reference:
        'The average says little; the midnight burst sizes everything. It needs almost six times the average dispatch rate and 267 workers instead of 47, so the fleet should scale on a schedule, not stay at peak size all day.\n\nWith four to five state changes per run, the burst means roughly 30,000 row changes per second. One relational primary only sustains that when claims and completions are **batched**, and this pressure is what eventually pushes large installations to partition the job store.\n\nStorage is dominated by run history, not by job definitions, so history is partitioned by time and old partitions are dropped.',
      rubric: [
        { id: 'burst', text: 'Sized dispatch rate and workers from the burst and compared them with the average', weight: 2, level: 'must' },
        { id: 'concurrency', text: 'Derived concurrent runs as rate times duration', weight: 2, level: 'must' },
        { id: 'store-pressure', text: 'Translated runs into store writes and concluded that batching or partitioning is needed', weight: 2, level: 'senior' },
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
        '**For job owners**\n\n```\nPOST /v1/jobs\nIdempotency-Key: 3b1f...\n{ "name": "weekly-report-4711",\n  "schedule": { "cron": "0 6 * * MON", "timeZone": "Europe/Berlin" },\n  "target": { "type": "http", "endpoint": "reports/run" },\n  "payload": { "customerId": "c-4711" },\n  "retry": { "maxAttempts": 5, "backoff": "exponential" },\n  "misfire": "fire-once", "overlap": "skip", "timeoutSeconds": 300 }\n-> 201 { "jobId": "j-93ab", "nextFireAt": "2027-01-04T05:00:00Z" }\n\nPOST /v1/jobs/{id}/pause     DELETE /v1/jobs/{id}\nGET  /v1/jobs/{id}/runs\n```\n\nA one-off job uses `"schedule": { "at": "2027-01-15T02:00:00Z" }`.\n\n**To the handler**\n\n```\nPOST https://reports.internal/run\nScheduler-Run-Id: j-93ab:2027-01-04T05:00:00Z\nScheduler-Attempt: 2\n-> 2xx done   202 accepted, will report   4xx permanent failure   5xx or timeout: retry\n\nPOST /v1/runs/{runId}/heartbeat     POST /v1/runs/{runId}/complete\n```\n\nThe **run id is the job id plus the scheduled time** of the occurrence. It is identical for every retry and survives a scheduler failover, so the handler can use it as an idempotency key. The attempt number travels separately.',
      rubric: [
        { id: 'schedule', text: 'Expresses recurring schedules with an explicit time zone and one-off schedules as an instant', weight: 2, level: 'must' },
        { id: 'run-id', text: 'Gives every occurrence a run id that is stable across retries', weight: 3, level: 'must' },
        { id: 'outcomes', text: 'Distinguishes success, retryable failure and permanent failure in the handler contract', weight: 2, level: 'senior' },
        { id: 'long-running', text: 'Provides heartbeat or asynchronous completion for long runs', weight: 1, level: 'senior' },
      ],
    },
    dataModel: {
      brief: 'Design the storage for jobs and runs. Show how due jobs are found and how one occurrence is claimed by exactly one scheduler.',
      prompts: [
        'Which index or partitioning makes "what is due now?" cheap?',
        'How do several schedulers avoid claiming the same job?',
        'What is stored for a recurring job: every future occurrence, or something else?',
        'What records that a worker currently holds a run?',
      ],
      reference:
        '**jobs**: `id`, `tenant_id`, schedule (cron and zone, or instant), target, payload, policies, `status`, `next_fire_at` (UTC). A partial index on `next_fire_at` for active jobs turns "what is due?" into a short range scan at the head of the index.\n\n**runs**: unique key `(job_id, scheduled_for)`, `status` (queued, running, succeeded, failed, dead), `attempt`, `lease_owner`, `lease_expires_at`. Partitioned by day.\n\n**Claiming due jobs**, in one transaction:\n\n```sql\nSELECT id, next_fire_at FROM jobs\n WHERE status = \'active\' AND next_fire_at <= now()\n ORDER BY next_fire_at\n LIMIT 500\n FOR UPDATE SKIP LOCKED;\n-- per job: INSERT INTO runs (job_id, scheduled_for, status) VALUES (?, ?, \'queued\');\n--          UPDATE jobs SET next_fire_at = ? WHERE id = ?;   -- next occurrence, or NULL\nCOMMIT;\n```\n\n`SKIP LOCKED` lets several schedulers poll at once: each skips rows another transaction has locked instead of waiting for them. The run row and the new `next_fire_at` commit together, so an occurrence is either fully claimed or not at all. The unique key on runs is a second line of defence: two schedulers that somehow fire the same occurrence collide on the insert.\n\nOnly the **next** occurrence of a recurring job is stored. It is computed in the job\'s time zone and saved as a UTC instant.\n\nThe alternative model is **time buckets** in a partitioned key-value store: the partition key is a shard number plus the minute, and a scheduler that owns the shard reads one partition per minute.',
      rubric: [
        { id: 'due-index', text: 'Finds due jobs through an index or bucket ordered by due time, never a scan', weight: 3, level: 'must' },
        { id: 'claim', text: 'Makes the claim atomic and safe under concurrent schedulers (row locks with skip, or conditional writes)', weight: 3, level: 'must' },
        { id: 'run-key', text: 'Keys a run by job and scheduled time so a double firing collides', weight: 2, level: 'senior' },
        { id: 'next-only', text: 'Stores only the next occurrence of a recurring job, as a UTC instant derived from a zoned schedule', weight: 2, level: 'senior' },
        { id: 'lease-fields', text: 'Models the worker lease (owner, expiry, attempt) on the run', weight: 2, level: 'senior' },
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
        { id: 'separate', text: 'Separates scheduling from execution with a buffer between them', weight: 2, level: 'must' },
        { id: 'no-loss-handoff', text: 'Closes the gap between claiming a run and enqueuing it (outbox or republish)', weight: 3, level: 'senior' },
        { id: 'lease', text: 'Detects dead workers through leases and heartbeats and requeues their runs', weight: 3, level: 'must' },
        { id: 'multi-scheduler', text: 'Runs several schedulers and explains what coordinates them', weight: 2, level: 'must' },
      ],
    },
    technology: {
      brief: 'Choose technologies for the job store and the hand-off to workers. Explain why the schedule itself is not kept in a message broker.',
      prompts: [
        'Why this job store?',
        'Which queue, and why not a log such as Kafka?',
        'Why not let a broker\'s delayed delivery do the scheduling?',
      ],
      reference:
        '- **PostgreSQL** as the job store. Transactions make the claim atomic, `FOR UPDATE SKIP LOCKED` (PostgreSQL 9.5 and later, MySQL 8.0 and later) lets schedulers poll concurrently, and a synchronous standby protects acknowledged jobs. The cost is churn: every run updates an indexed column, so the jobs table needs aggressive autovacuum and the runs table needs partitions that can be dropped.\n- **A work queue with per-message acknowledgement** (RabbitMQ quorum queues, or SQS). A message is redelivered when its consumer dies, and one slow run does not block others. Kafka works for short, uniform jobs, but a slow run holds up its partition and offsets cannot acknowledge out of order.\n- **Not broker-side delays** for the schedule: SQS delays a message by at most 15 minutes, and RabbitMQ\'s message TTL with dead-lettering expires messages only at the head of a queue, so it suits short, uniform delays. Neither lets you query, update or cancel a pending job. A Redis sorted set scored by fire time is a real delay queue for short horizons, but its durability rests on Redis persistence and asynchronous replication.\n- **No coordination service** in this design: the database arbitrates. Partitioned ownership (see the variants) needs one, for example etcd.\n\nBefore building any of this: a clustered Quartz with a JDBC job store, a workflow engine, or a cloud scheduler covers many needs at moderate scale.',
      rubric: [
        { id: 'store', text: 'Justifies the job store by the need for an atomic, concurrent claim and durable acknowledgement', weight: 2, level: 'must' },
        { id: 'queue', text: 'Chooses the queue by acknowledgement and head-of-line behaviour', weight: 2, level: 'senior' },
        { id: 'broker-delay', text: 'Explains the limits of broker-side delays for long-horizon, cancellable schedules', weight: 2, level: 'senior' },
        { id: 'churn', text: 'Names the operational cost of an update-heavy table (vacuum, bloat, partitioning)', weight: 1, level: 'staff' },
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
        '- **Schedulers** scale by adding instances; `SKIP LOCKED` spreads due jobs among them. Claims are batches of a few hundred jobs, so the cost per job is small.\n- **Workers** scale on the age of the oldest queued run. The midnight burst is predictable, so scale ahead of it on a schedule.\n- **The job store primary is the first bottleneck.** Reduce its load by batching state changes, and by **spreading the burst**: let owners ask for "some time in this hour" and add jitter to default daily schedules. The 5-minute objective exists so that the queue can flatten the peak.\n- **Beyond one primary:** shard the job store by a hash of the job id. Firing never needs a cross-shard query, so each shard can have its own primary and its own schedulers. This is **partitioned ownership**, and with it comes the question of who owns a shard, which needs leases and fencing.\n- **Tenants:** per-target concurrency limits keep one team from occupying the whole worker fleet.',
      rubric: [
        { id: 'bottleneck', text: 'Identifies the job store primary as the first bottleneck', weight: 2, level: 'must' },
        { id: 'burst', text: 'Flattens or pre-scales for round-time bursts (jitter, scheduled scaling, queue as buffer)', weight: 2, level: 'senior' },
        { id: 'shard', text: 'Scales further by sharding on job id and recognises the ownership problem this creates', weight: 2, level: 'staff' },
        { id: 'tenant-limit', text: 'Limits concurrency per tenant or target', weight: 1, level: 'senior' },
      ],
    },
    consistency: {
      brief: 'State exactly what is guaranteed about how many times a job runs, and what the lease does and does not guarantee.',
      prompts: [
        'Can the scheduler provide exactly-once execution? Why or why not?',
        'A worker pauses for a minute and then carries on: what protects the run?',
        'Whose clock decides that a job is due or a lease has expired?',
      ],
      reference:
        '- **The job store is the single source of truth** and is strongly consistent: one primary, synchronous standby. When it is unreachable nothing fires. That is the chosen side of the trade-off: late, not duplicated.\n- **An occurrence is recorded exactly once** (unique run key). **Its execution is at-least-once.** A handler can be invoked twice when a lease expires, an acknowledgement is lost, or a call times out although the handler succeeded. Exactly-once execution of a side effect in another system is not achievable, because the scheduler cannot invoke the handler and record the outcome atomically. What can be built is an exactly-once *effect*: at-least-once delivery plus a handler that deduplicates on the run id.\n- **At-most-once** is offered per job: the run is marked done before the call. It suits jobs where a duplicate is worse than a miss.\n- **Leases depend on time.** A paused worker may believe it still holds a lease that has expired. So the attempt number acts as a **fencing token**: heartbeats and completions are conditional on the run still being at that attempt, and a stale worker\'s write is rejected. That protects the scheduler\'s records, not the handler\'s side effect, which again relies on idempotency.\n- **One clock:** due times and lease expiry are compared against the database\'s `now()`, not against each instance\'s clock.',
      rubric: [
        { id: 'no-exactly-once', text: 'States that exactly-once execution is not achievable and explains the gap', weight: 3, level: 'must' },
        { id: 'idempotent-handler', text: 'Places deduplication in the handler, keyed by the run id', weight: 3, level: 'must' },
        { id: 'fencing', text: 'Uses a fencing token or conditional write so a stale lease holder cannot overwrite newer state', weight: 2, level: 'senior' },
        { id: 'at-most-once', text: 'Offers at-most-once as an explicit per-job choice', weight: 1, level: 'staff' },
        { id: 'clock', text: 'Avoids comparing times across different machines\' clocks', weight: 1, level: 'staff' },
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
        '- **Scheduler dies during a claim:** the transaction rolls back, the row locks disappear, another instance claims those jobs on its next poll.\n- **Scheduler dies after commit, before publishing:** the run is `queued` in the store but not in the queue. The republish sweep picks it up.\n- **Worker dies during a run:** heartbeats stop, the lease expires, the reaper requeues the run with the next attempt number. The handler may be invoked a second time.\n- **Handler fails or times out:** retry with exponential backoff and jitter up to the limit, then mark the run dead and alert the owner. A timeout does not mean the handler did nothing.\n- **Queue unavailable:** runs accumulate as `queued` in the store and are published when it returns.\n- **Job store unavailable:** nothing fires. Workers finish what they hold and keep retrying the completion write.\n- **Downtime of the service (misfires):** on recovery, many jobs are overdue. Each job\'s **misfire policy** decides: fire once now, skip to the next occurrence, or fire each missed occurrence up to a cap. Kubernetes CronJobs expose the same decisions as `startingDeadlineSeconds` and `concurrencyPolicy`. Catch-up is rate-limited so that recovery does not stampede the handlers.',
      rubric: [
        { id: 'scheduler-crash', text: 'Shows that a scheduler crash at any point neither loses nor permanently locks a job', weight: 2, level: 'must' },
        { id: 'worker-crash', text: 'Recovers runs of dead workers by lease expiry and accepts the possible duplicate', weight: 2, level: 'must' },
        { id: 'misfire', text: 'Defines misfire handling per job and throttles catch-up after downtime', weight: 3, level: 'senior' },
        { id: 'timeout-ambiguity', text: 'Treats a timed-out handler call as an unknown outcome, not as a failure', weight: 2, level: 'senior' },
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
      brief: 'Say what you would measure and alert on. Consider how you would notice that the scheduler has silently stopped.',
      prompts: [
        'What is the main indicator of the service\'s health?',
        'How do you detect that nothing is firing at all?',
        'Which signals point at duplicates or dying workers?',
      ],
      reference:
        '- **Scheduling delay**: actual start minus scheduled time, as percentiles. This is the service-level indicator.\n- **Overdue jobs**: the number of active jobs with a due time older than a threshold, and the age of the oldest. It rises when schedulers stall.\n- **A canary job** that fires every minute and is checked by an **external** monitor that alerts when the signal is missing. A scheduler cannot be trusted to report its own death.\n- Queue depth and age of the oldest message; worker slot utilisation.\n- Run outcomes per tenant: succeeded, retried, dead. **Lease expirations** and **rejected stale completions**: the first shows dying workers or leases that are too short, the second shows duplicates actually happening.\n- Job store: claim transaction latency, lock waits, dead tuples on the jobs table, replication lag.\n- Handler latency and error rate per target, which the owners need as well.',
      rubric: [
        { id: 'delay', text: 'Uses scheduling delay as the primary indicator', weight: 2, level: 'must' },
        { id: 'overdue', text: 'Tracks overdue jobs to detect stalled schedulers', weight: 2, level: 'must' },
        { id: 'canary', text: 'Adds an externally checked canary or dead-man\'s switch', weight: 2, level: 'senior' },
        { id: 'duplicates', text: 'Counts lease expirations and rejected stale writes as evidence of duplicates', weight: 1, level: 'staff' },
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
        'The worker fleet and the job store are sized for a few minutes around midnight. Scheduled scaling of workers, and jitter that spreads the burst, are the main cost levers. Run history is the bulk of the storage and should have a short, explicit retention.\n\n**Simpler:** one database that is both schedule and queue, with workers claiming runs directly using `SKIP LOCKED`. No broker and no separate scheduler tier. It serves a few thousand runs per second, which is more than most organisations need. For a handful of jobs, the platform\'s own cron facility is enough.\n\n**More elaborate:** partitioned ownership with in-memory timers gives horizontal scale and finer precision, and costs a coordination service, fencing, and a much larger surface for subtle bugs.\n\n**Buying:** cloud schedulers and workflow engines provide at-least-once triggers with retries. Building is justified by volume, by multi-tenant policies they do not offer, or by a requirement to stay inside your own infrastructure. The cost that is easy to overlook is not the service itself: it is teaching every team to write idempotent handlers.',
      rubric: [
        { id: 'burst-cost', text: 'Identifies burst-sized capacity as the cost driver and proposes scheduled scaling or jitter', weight: 2, level: 'must' },
        { id: 'simpler', text: 'Describes a simpler design and when it is sufficient', weight: 2, level: 'must' },
        { id: 'buy', text: 'Weighs building against an existing scheduler or managed service', weight: 2, level: 'senior' },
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
        worked: '2,000,000 ÷ 300 seconds = **6,667 runs/second**, about 5.8 times the average. This, not the average, sizes the system.',
      },
      {
        id: 'workers',
        prompt: 'How many dispatch workers are needed during the midnight burst?',
        unit: 'workers',
        expected: 267,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: 'Concurrent runs = rate × duration = 6,667 × 2 s ≈ 13,333. ÷ 50 per worker = 266.7, so **267 workers**. At the average rate: 1,157 × 2 s ≈ 2,315 concurrent runs, ÷ 50 = 46.3, so 47 workers. The fleet should scale on a schedule.',
      },
      {
        id: 'heartbeats',
        prompt: 'How many lease heartbeat writes per second reach the job store during the burst?',
        unit: 'writes/second',
        expected: 1333,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '13,333 concurrent runs ÷ 10 s = **1,333 writes/second**, on top of claims and completions. For 2-second calls a lease longer than the call makes most heartbeats unnecessary; they matter for the long tail.',
      },
      {
        id: 'history',
        prompt: 'How much storage does 30 days of run history need?',
        unit: 'GB',
        expected: 900,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '100,000,000 runs/day × 30 days × 300 bytes = 900,000,000,000 bytes = **900 GB**. Deleting 100 million rows a day with DELETE would be a workload of its own, so history is partitioned by day and whole partitions are dropped.',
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
          { id: 'sched', kind: 'worker', label: 'Schedulers: claim due jobs, requeue expired leases', instances: 3, pos: [880, 120] },
          { id: 'queue', kind: 'rabbitmq', label: 'Work queue (run ids)', instances: 3, pos: [1100, 120] },
          { id: 'workers', kind: 'worker', label: 'Dispatch workers (lease, heartbeat)', instances: 60, pos: [1320, 240] },
          { id: 'handlers', kind: 'service', label: 'Job handlers (owned by teams, idempotent)', instances: 2, pos: [1540, 240] },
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
        'The default up to several thousand runs per second: the database arbitrates every claim, so there is no leader election and no ownership protocol to get wrong.',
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
          { id: 'store', kind: 'nosql-db', label: 'Job store: partition = shard + minute', instances: 6, pos: [440, 240] },
          { id: 'coord', kind: 'service', label: 'Coordination service: shard leases with epochs', instances: 3, pos: [660, 0] },
          { id: 'sched', kind: 'worker', label: 'Shard owners: load next buckets into timer wheels', instances: 8, pos: [660, 120] },
          { id: 'log', kind: 'kafka', label: 'Due runs', instances: 3, pos: [880, 120] },
          { id: 'workers', kind: 'worker', label: 'Dispatch workers', instances: 60, pos: [1100, 240] },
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
        'Ownership of a shard must be decided by leases, and a lease alone does not prevent two owners: every write needs a fencing check in the store. A coordination service becomes a dependency of the firing path. Popular minutes produce very large buckets that need sub-partitioning. Cancelling a job that is already loaded into memory needs extra care. Much more to test.',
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
          { id: 'workers', kind: 'worker', label: 'Workers: claim due runs with SKIP LOCKED, invoke, heartbeat', instances: 10, pos: [660, 120] },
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
      rationale: 'Jobs are due days or months ahead. Timers that exist only in a process\'s memory are lost on the next restart.',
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
      rationale: 'Validation, quotas, tenant isolation and target registration live in the API. Without it a tenant can schedule anything against any endpoint.',
    },
    {
      id: 'no-direct-store',
      title: 'Job owners do not write to the job store directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'nosql-db', 'shard', 'replica'] } },
      severity: 'anti-pattern',
      rationale: 'Shared tables as an integration interface freeze the schema and bypass every policy the service enforces.',
    },
    {
      id: 'workers-redundant',
      title: 'Scheduling and execution run on more than one instance',
      check: { t: 'redundant', sel: { kind: 'worker' } },
      severity: 'recommended',
      rationale: 'A single scheduler or worker is a single point of failure, and the hard parts of this problem (claims, leases) only appear once there are several.',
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
      rationale: 'Every firing decision goes through the store. Without a standby, its loss stops all jobs and loses acknowledged ones.',
    },
    {
      id: 'handoff-buffer',
      title: 'A queue separates finding due jobs from running them',
      check: { t: 'count', sel: { kind: ['rabbitmq', 'kafka', 'redis'] }, min: 1 },
      severity: 'recommended',
      rationale: 'A buffer absorbs round-time bursts and keeps slow handlers from stalling the schedulers. Workers that claim runs straight from the database are a sound alternative at lower volume.',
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
        '**During the outage** nothing can be claimed, so nothing fires. That is intended: every firing decision passes through one consistent store, so jobs are late instead of duplicated or lost. Schedulers retry with backoff and the API answers 503.\n\n**Runs in flight** keep executing, but workers can neither heartbeat nor record completion. They must keep the outcome and retry the write. Meanwhile their leases expire. If the reaper runs as soon as the new primary is up, it requeues about 2,000 runs that have in fact finished or are still running: a wave of duplicates. Give the reaper a **grace period** after a failover, long enough for live workers to report, and accept a completion as long as the run is still at that worker\'s attempt.\n\n**The backlog:** at 00:01:30 more than 2 million jobs are overdue. They are late, not misfired, unless a job\'s own deadline says otherwise. Drain them through the normal path at a bounded rate, so that recovery does not stampede the handlers or the fresh primary.\n\n**Lost writes**, if replication was asynchronous: a recorded completion or a recorded claim that is missing on the new primary leads to a second invocation, which the handler absorbs because the run id is derived from job id and scheduled time and is therefore the same again. A *job creation* that was acknowledged and is now missing is a silent loss, and only **synchronous replication** prevents it.',
      rubric: [
        { id: 'late-not-dup', text: 'States that nothing fires during the outage and that this is a deliberate choice', weight: 2, level: 'must' },
        { id: 'in-flight', text: 'Handles in-flight runs: workers retry the completion write and the reaper waits before requeuing', weight: 3, level: 'senior' },
        { id: 'backlog', text: 'Drains the overdue backlog at a controlled rate and applies per-job deadlines', weight: 2, level: 'senior' },
        { id: 'lost-writes', text: 'Works out what asynchronous replication loses and why deterministic run ids and synchronous commit matter', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Let schedulers fire from a local cache of upcoming jobs while the store is down', why: 'Nothing records those firings. After recovery the store fires the same occurrences again, and two schedulers with the same cache both fire them. It trades late for duplicated and unaudited.' },
        { text: 'Requeue every run with an expired lease as soon as the new primary is up', why: 'Leases expired because heartbeats could not be written, not because workers died. Most of those runs are done or still running.' },
        { text: 'Dispatch the whole backlog at full speed to catch up', why: 'Two million simultaneous invocations overload handlers and the new primary, and the resulting timeouts create retries on top.' },
      ],
    },
    {
      id: 'two-owners',
      kind: 'network-partition',
      narrative:
        'To scale past one database, the team moved to partitioned ownership. Jobs are hashed into 256 shards, and each scheduler holds time-based leases on some shards in a coordination service. An owner preloads the next minute of its shards into memory and publishes due runs straight to the queue. A network partition now cuts scheduler A off from the coordination service, but not from the queue. A\'s lease on shard 17 expires and scheduler B acquires it. A has not noticed yet. For about 20 seconds both fire the jobs of shard 17.',
      ask: 'Which mechanism stops this from becoming duplicate executions, and where does that mechanism have to live? Change the design accordingly.',
      reference:
        'A time-based lease cannot guarantee a single owner. The holder decides "I still own this" from its own clock, and any pause between that check and the action it guards makes the check worthless. The decision has to be made by **the resource being written to**, not by the writer.\n\n- **Fencing.** Each lease grant carries an epoch that only increases. Every write an owner makes to the job store includes its epoch, and the store rejects a write whose epoch is lower than the highest it has seen for that shard. After B\'s first write, A\'s writes fail.\n- **But here A publishes straight to the queue, which checks nothing.** So a firing must first pass through a store that can refuse it: insert the run under its unique key `(job_id, scheduled_for)`, with the epoch condition, and publish **only if that insert succeeded**. Preloading into memory is a fine optimisation. Deciding to fire from memory alone is the bug.\n- **Two more layers** remain necessary, because a publish can also be retried: workers lease a run with a conditional update, so a second delivery finds it taken, and handlers deduplicate on the run id.\n- **Self-fencing:** A should stop firing when it has not renewed its lease by a deadline well before expiry. That shrinks the overlap. It cannot remove it.',
      rubric: [
        { id: 'lease-limits', text: 'Explains why lease timing alone cannot exclude two owners', weight: 2, level: 'must' },
        { id: 'store-check', text: 'Puts the check in the store: a unique run key or a fencing epoch verified on write', weight: 3, level: 'must' },
        { id: 'record-then-publish', text: 'Notices that publishing from memory bypasses every check, and records the run before publishing', weight: 2, level: 'senior' },
        { id: 'layers', text: 'Keeps conditional worker leases and idempotent handlers as further layers', weight: 2, level: 'senior' },
        { id: 'self-fence', text: 'Adds self-fencing and states that it only narrows the window', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Shorten the lease so the overlap is smaller', why: 'The overlap never reaches zero, and short leases cause needless ownership changes on every brief hiccup.' },
        { text: 'Synchronise clocks more tightly and trust lease expiry', why: 'A process pause between checking the lease and acting on it is not a clock synchronisation problem.' },
        { text: 'Take a distributed lock around each firing', why: 'A lock with a timeout is the same lease problem again, unless the resource it protects verifies a fencing token.' },
      ],
    },
    {
      id: 'slow-handler',
      kind: 'slow-downstream',
      narrative:
        'One team\'s report handler normally answers in 200 ms. Its database is overloaded and calls now take 30 seconds. That team owns 15% of all runs. Within minutes, scheduling delay rises for every tenant.',
      ask: 'Explain why other tenants are affected. Change the design so that one slow handler cannot delay unrelated jobs, and say what happens to the slow team\'s jobs in the meantime.',
      reference:
        'The coupling is the shared pool of worker slots behind one first-in, first-out queue. At the average rate the slow team produces about 174 runs per second. At 30 seconds each, that is about 5,200 calls in flight, more than twice the 2,350 slots of the normal fleet of 47 workers. Every slot ends up waiting on that one handler and all other runs queue behind them. Retries after timeouts add still more calls to a handler that is already overloaded.\n\n- **Timeouts** per job, well below the lease duration, so that a slot is not held indefinitely.\n- **A concurrency limit per target** (a bulkhead). Only N calls to one target may be in flight. The rest wait in that tenant\'s own lane, through per-tenant queues or a semaphore with delayed requeue, and do not occupy shared slots.\n- **A circuit breaker per target.** After sustained timeouts, stop calling, defer that target\'s runs with backoff and jitter, and probe for recovery. This also protects the struggling handler.\n- **Asynchronous completion** for long work: the handler accepts with 202 and reports back, which frees the slot.\n\nThe slow team\'s jobs are late, and their own policies decide the rest. With overlap set to skip, a job that fires every minute does not pile up thirty copies. The owner is alerted.',
      rubric: [
        { id: 'coupling', text: 'Identifies shared worker slots and a common queue as the coupling, ideally with numbers', weight: 2, level: 'must' },
        { id: 'bulkhead', text: 'Limits concurrency per target or gives tenants separate lanes', weight: 3, level: 'must' },
        { id: 'breaker', text: 'Adds timeouts and a per-target circuit breaker with backoff to stop retry amplification', weight: 2, level: 'senior' },
        { id: 'policies', text: 'Applies overlap and misfire policies to the slow tenant\'s backlog', weight: 2, level: 'senior' },
        { id: 'async', text: 'Offers asynchronous completion for long-running handlers', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Scale out the dispatch workers', why: 'New slots fill with more calls to the same handler, which is already overloaded. Other tenants gain a few minutes at best.' },
        { text: 'Retry timed-out calls immediately so the jobs are not late', why: 'The first call may still be running, so this produces concurrent duplicates and a retry storm against the slow handler.' },
        { text: 'Lengthen all leases so slow runs are not reaped', why: 'It hides the problem and delays the detection of dead workers for every tenant.' },
      ],
    },
    {
      id: 'ran-not-recorded',
      kind: 'processed-not-committed',
      narrative:
        'A worker invokes the billing team\'s handler for the run "monthly-invoice-8841, scheduled for 2027-01-01T00:00Z". The handler creates the invoice, charges the customer and returns 200. Before the worker records the completion, its node is terminated. Thirty seconds later the lease expires and the run is dispatched again.',
      ask: 'Can the scheduler prevent the second invocation? If not, what exactly prevents the second charge, and what must the scheduler guarantee for that to work?',
      reference:
        'The scheduler cannot prevent it. Invoking the handler and recording the outcome are two actions in two systems, and no atomic operation spans them. From the job store\'s point of view, a worker that died after the call looks exactly like one that died before it. The only choices are to deliver again (at-least-once) or not (at-most-once). Exactly-once execution is not on offer; an exactly-once **effect** is.\n\n**What prevents the second charge:**\n\n- The handler deduplicates **in the same database transaction** as its effect: it inserts the run id under a unique key together with the invoice, or the invoice itself is unique per job and period. The second invocation hits the constraint and returns the stored result as a success.\n- For the charge at an external payment provider, the handler passes an idempotency key derived from the run id, so a repeated call cannot charge twice.\n\n**What the scheduler must guarantee:**\n\n- The run id is **stable**: job id plus scheduled time, the same for every attempt and after any failover. The attempt number is a separate field.\n- It keeps delivering until it has an explicit outcome.\n\n**Options and mitigations:**\n\n- At-most-once as a per-job setting for handlers that cannot be made idempotent. A crash then loses the run, and it must be surfaced as "outcome unknown" for manual reconciliation.\n- Graceful shutdown makes the case rarer: on a termination signal a worker stops taking runs and records the ones in flight. It cannot make it impossible.',
      rubric: [
        { id: 'impossible', text: 'States that the scheduler cannot make execution exactly-once, and why', weight: 3, level: 'must' },
        { id: 'handler-dedupe', text: 'Deduplicates in the handler, atomically with the side effect', weight: 3, level: 'must' },
        { id: 'stable-id', text: 'Requires a run id that is stable across attempts and failovers', weight: 2, level: 'senior' },
        { id: 'downstream-key', text: 'Passes an idempotency key on to external systems', weight: 1, level: 'senior' },
        { id: 'at-most-once', text: 'Offers at-most-once as an explicit choice with visible unknown outcomes', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Record every run as completed before invoking the handler', why: 'Every worker crash then becomes a silently skipped job. At-most-once has to be a deliberate per-job choice, not the default.' },
        { text: 'Have the worker check a "done" flag that the handler sets in Redis', why: 'The flag is not atomic with the invoice either. The same gap now sits between the handler\'s database and Redis.' },
        { text: 'Wrap the handler call and the completion write in a distributed transaction', why: 'The side effects include an external payment provider that cannot take part, and the scheduler would become a transaction coordinator for every team\'s database.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'A job is scheduled for 02:30 every day in the Europe/Berlin time zone. What happens on the two days a year when the clocks change, and how do you store the schedule?',
      difficulty: 'advanced',
      keyPoints: [
        'Store the cron expression and an IANA zone name, never a fixed UTC offset; compute the next occurrence in local time and persist it as a UTC instant',
        'In spring 02:30 does not exist: define and document a rule (fire at the next valid instant, or skip)',
        'In autumn 02:30 occurs twice: fire once, and make the run id unambiguous for that day',
        'Materialise only the next occurrence, because time zone rules change and precomputed future instants would go stale',
      ],
    },
    {
      prompt: 'The team wants to replace polling with in-memory timers so that jobs fire with millisecond precision. What is gained, and what has to be rebuilt?',
      difficulty: 'expert',
      keyPoints: [
        'Gained: no polling interval and less idle query load; a timing wheel fires large numbers of timers cheaply',
        'Memory is not durable, so the store remains the source of truth and timers must be reloadable after a crash; only a short window ahead is held in memory',
        'Someone must own each timer: partitioned ownership with leases, and fencing checked by the store before any firing takes effect',
        'Cancelling or updating a job that is already loaded needs a path to the owner, or a check against the store at fire time',
        'End-to-end precision is still bounded by the queue and the handler, so a hybrid (store beyond the next minute, timers within it) usually suffices',
      ],
    },
  ],
  references: [
    { title: 'PostgreSQL documentation: SELECT, the locking clause (FOR UPDATE, SKIP LOCKED)', url: 'https://www.postgresql.org/docs/current/sql-select.html', kind: 'official' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 8, "The Truth Is Defined by the Majority" (leases and fencing tokens)' },
    { title: 'Martin Kleppmann: How to do distributed locking', url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html', kind: 'article' },
    { title: 'Kubernetes documentation: CronJob (concurrency policy, starting deadline, time zones)', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/', kind: 'official' },
    { title: 'Varghese and Lauck: Hashed and Hierarchical Timing Wheels', kind: 'paper', locator: 'ACM SOSP 1987' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
