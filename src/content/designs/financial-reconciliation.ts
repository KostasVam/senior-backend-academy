import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-financial-reconciliation',
  title: 'Financial reconciliation platform',
  summary:
    'Reconcile an internal ledger against bank statements and payment provider settlement files, daily and near-real-time, so that every record is accounted for exactly once and every decision can be explained to an auditor.',
  difficulty: 'advanced',
  tags: ['reconciliation', 'idempotency', 'batch-processing', 'audit-trail', 'matching', 'financial'],
  relatedModules: ['financial', 'databases', 'distributed-systems', 'kafka'],
  estimatedMinutes: 75,

  sections: {
    problem: {
      brief:
        'A payments company records every movement of money in its own ledger. The same movements are reported independently by banks (account statements) and by payment providers (settlement files). The two views must agree; where they do not, somebody has to find out why before the difference becomes a loss.\n\nDesign a platform that ingests the external files in their various formats, matches external records against ledger records, classifies what does not match, and gives operations staff the tools to investigate and resolve the differences. It runs as a daily batch per source and also continuously during the day. Files arrive late, get corrected and are sometimes sent twice.',
      prompts: [],
      reference:
        'A reconciliation platform is a control, and its value is that people can trust its statement "everything matched except these items". That shapes the priorities: completeness and reproducibility come before speed, and being late is better than being wrong. The interesting decisions are how inputs are kept immutable and identified, how matching stays deterministic and repeatable when inputs change, how reruns avoid double counting, and how the hard residue reaches humans in a form they can work through.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm, and what you leave out.',
      prompts: [
        'What kinds of match exist beyond "same reference, same amount"?',
        'What happens to records that do not match?',
        'What can operations staff do, and what must they not be able to do alone?',
      ],
      reference:
        '- **Ingest** files from many sources and channels (SFTP, API, object drop) in several formats: ISO 20022 `camt.053` XML, MT940, delimited and fixed-width files.\n- **Normalise** every record into one canonical form, keeping the link to its source line.\n- **Match** ledger records to external records with ordered rules:\n  - *exact* on a shared unique reference and amount;\n  - *tolerance* on amount (fees, rounding) or date (value date a day or two apart);\n  - *one-to-many and many-to-one* (one bank credit for a whole settlement batch).\n- **Classify breaks:** missing in ledger, missing externally, amount mismatch, duplicate, timing difference. **Age** them in buckets.\n- **Case management:** assign, comment, attach evidence, resolve by manual match, write-off or a requested ledger correction. Sensitive resolutions need a second approver.\n- **Rerun** a reconciliation for a scope after late or corrected input, without duplicating results or losing manual decisions.\n- **Report and sign off** per account and day, including a balance proof.\n- **Audit trail** of every automated and manual decision.\n\nOut of scope unless asked: posting corrections into the ledger itself, payment initiation, regulatory report formats.',
      rubric: [
        { id: 'match-types', text: 'Covers exact, tolerance and one-to-many matching', weight: 2, level: 'must' },
        { id: 'breaks', text: 'Includes classification and ageing of breaks, not only detection', weight: 2, level: 'must' },
        { id: 'reruns', text: 'Requires reruns that preserve manual decisions', weight: 2, level: 'senior' },
        { id: 'four-eyes', text: 'Requires approval by a second person for sensitive resolutions', weight: 1, level: 'senior' },
        { id: 'scope', text: 'States what is out of scope, in particular that the platform does not change the ledger', weight: 1, level: 'must' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements and put them in priority order.',
      prompts: [
        'What does "correct" mean for this platform, precisely?',
        'What must be true if the same reconciliation is run twice?',
        'What are the deadlines, and what happens when one is missed?',
      ],
      reference:
        'In priority order:\n\n1. **Completeness:** every ingested record ends in exactly one state: matched, or an open or resolved break. Nothing is dropped, nothing is counted twice. File-level control totals (record count, sum) must tie out.\n2. **Determinism and reproducibility:** the same inputs and the same rule version give the same result, whenever and however often the run executes.\n3. **Idempotency:** re-delivering a file, a message or a whole run changes nothing.\n4. **Auditability:** for any match or resolution, show the inputs, the rule and its version, the actor and the time. Records are retained for years (seven is common) and cannot be altered.\n5. **Timeliness:** the daily reconciliation is complete before the business cutoff, for example within two hours of the last file. Intraday matching lags by minutes.\n6. **Availability:** moderate. This is a back-office system; a delayed run is acceptable, a wrong one is not.\n7. **Exact arithmetic:** amounts as integers in minor units with a currency; no floating point.',
      rubric: [
        { id: 'completeness', text: 'Defines completeness as every record in exactly one terminal state, verified by control totals', weight: 3, level: 'must' },
        { id: 'determinism', text: 'Requires deterministic, reproducible results tied to a rule version', weight: 3, level: 'must' },
        { id: 'priority', text: 'Ranks correctness above timeliness and availability, and says so', weight: 2, level: 'senior' },
        { id: 'retention', text: 'States retention and immutability requirements', weight: 1, level: 'senior' },
        { id: 'money', text: 'Requires exact decimal arithmetic', weight: 1, level: 'must' },
      ],
    },
    workload: {
      brief:
        'Assume: 43,200,000 ledger records per day and a similar number of external records; about 300 files a day from 25 sources, the largest several gigabytes; an intraday feed peaking at four times its average; and 0.2% of records left unmatched by automatic rules.',
      prompts: [
        'How is the load distributed over the day?',
        'How is it distributed over accounts?',
        'Which part of the workload involves people, and how large is it?',
      ],
      reference:
        'Two shapes overlap. The **batch** shape: most volume arrives as a few very large files around bank and provider cutoffs, and must be processed inside a window. The **stream** shape: a steady flow of ledger entries and provider notifications during the day. Data is written once and never updated; reads are concentrated on the small unmatched residue.\n\nVolume is **skewed by account**: one or two main settlement accounts carry most records, so partitioning by account alone leaves a hot partition.\n\nInputs are unreliable in time: files are late, arrive out of business-date order, and are corrected afterwards.\n\nThe human workload is the expensive part. Thousands of breaks a day reach analysts, and every tenth of a percentage point of automatic match rate changes staffing.',
      rubric: [
        { id: 'two-shapes', text: 'Distinguishes the bursty batch load from the steady intraday stream', weight: 2, level: 'must' },
        { id: 'skew', text: 'Anticipates skew toward a few very large accounts', weight: 2, level: 'senior' },
        { id: 'human-cost', text: 'Recognises the human workload on breaks as a first-class part of the system', weight: 2, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Estimate the ingest and matching rates, check whether naive matching is feasible, and size the human workload. Work through the steps below.',
      prompts: ['What do the numbers tell you about the matching algorithm and about where to invest?'],
      reference:
        'The rates are comfortable: a few thousand records per second, a handful of workers. Two other numbers decide the design. Comparing everything with everything would take **216 days** for one day of data, so matching must be a join on keys inside small partitions, never a search across the whole set. And 8,640 breaks a day for humans is, at roughly 120 per analyst, a team of about 70. The largest return is not faster hardware; it is better rules, better classification and automatic resolution of timing differences.',
      rubric: [
        { id: 'window', text: 'Derived the required matching throughput from the batch window', weight: 2, level: 'must' },
        { id: 'no-all-pairs', text: 'Showed that all-pairs comparison is infeasible and concluded that matching needs keys and partitions', weight: 3, level: 'must' },
        { id: 'people', text: 'Quantified the manual workload and drew a conclusion about where to invest', weight: 2, level: 'senior' },
      ],
    },
    api: {
      brief: 'Define the interfaces: how a file enters, how a run is started and inspected, and what operations staff call to work on breaks.',
      prompts: [
        'What identifies a file, and what happens when the same file is submitted again?',
        'What defines the scope and the inputs of a run?',
        'Which operations on a break need a version check or an approval?',
      ],
      reference:
        '**Ingestion** (called by channel adapters)\n\n```\nPOST /files   { source, externalFileId, businessDate, sequence, sha256, storageUri }\n  -> 201 { fileId, status: "RECEIVED" }\n  -> 200 { fileId, status }            same source and checksum: already known\n  -> 202 { fileId, supersedes }        same externalFileId or date and sequence, new content: a correction\n```\n\n**Runs**\n\n```\nPOST /runs    { scope: { account, currency, valueDateFrom, valueDateTo }, ruleSetVersion, reason }\nGET  /runs/{runId}    -> status, input file ids, counts: matched, breaks opened, breaks closed\n```\n\nA run records exactly which files and which rule set version it used.\n\n**Breaks and cases**\n\n```\nGET  /breaks?status=OPEN&account=...&class=...&minAgeDays=3&cursor=...\nPOST /breaks/{id}/assignment          { assignee }\nPOST /breaks/{id}/resolution          If-Match: <version>\n     { type: "MANUAL_MATCH" | "WRITE_OFF" | "LEDGER_CORRECTION_REQUESTED", recordIds, reason }\n  -> 202 { approvalId }                when a second approver is required\n  -> 409                               the break changed or a record is already matched\nPOST /approvals/{id}/decision         { approve, comment }       approver must differ from requester\n```\n\n**Events out:** `BreakOpened`, `BreakResolved`, `RunCompleted`, for dashboards and for the ledger team.',
      rubric: [
        { id: 'file-identity', text: 'Identifies files by source and content checksum, and distinguishes a resend from a correction', weight: 3, level: 'must' },
        { id: 'run-inputs', text: 'Makes a run explicit about scope, inputs and rule version', weight: 2, level: 'must' },
        { id: 'optimistic', text: 'Protects break resolution with a version check and reports conflicts', weight: 2, level: 'senior' },
        { id: 'approval', text: 'Models approval as a separate step by a different person', weight: 2, level: 'senior' },
      ],
    },
    dataModel: {
      brief: 'Design the data model: files, canonical records, matches, breaks, rules and audit. Show which constraints carry the correctness guarantees.',
      prompts: [
        'Which data is immutable, and which is derived and can be recomputed?',
        'Which constraint guarantees a record is never matched twice?',
        'How is a corrected record represented without losing the original?',
      ],
      reference:
        '**Immutable inputs**\n\n- `ingested_file(id, source, external_file_id, business_date, sequence, sha256, storage_uri, record_count, control_sum_minor, status, supersedes_file_id)`, `UNIQUE (source, sha256)`\n- `recon_record(id, side, source, file_id, line_no, natural_key, account_id, currency, amount_minor, direction, value_date, booking_date, reference_raw, reference_norm, superseded_by)`, `UNIQUE (file_id, line_no)` and `UNIQUE (source, natural_key, revision)`\n\n`natural_key` is the provider\'s own identifier for the transaction. It recognises the same transaction arriving in a different file. A correction inserts a new revision and sets `superseded_by` on the old row; nothing is updated in place or deleted.\n\n**Derived results**\n\n- `match_group(id, run_id, rule_id, rule_set_version, kind, difference_minor, created_by, voided_at, void_reason)`\n- `match_member(match_group_id, record_id, active)` with a **partial unique index on `record_id` where `active`**: a record belongs to at most one live match, whatever the application does.\n- `recon_break(id, record_id, class, opened_at, status, assignee, version)`, unique on `record_id` for open breaks, so a rerun cannot open the same break twice. Age is computed from `opened_at`, not stored.\n- `resolution(id, break_id, type, requested_by, approved_by, reason)`\n\n**Control data**\n\n- `rule_set(version, rules, approved_by, effective_from)`: immutable once approved.\n- `recon_run(id, scope, rule_set_version, input_file_ids, status)`\n- `audit_event(id, at, actor, action, entity, details, prev_hash, hash)`: append-only and hash-chained.\n\nMatches are voided, never deleted. Tables are partitioned by value date.',
      rubric: [
        { id: 'immutable', text: 'Separates immutable inputs from derived, recomputable results', weight: 3, level: 'must' },
        { id: 'unique-match', text: 'Enforces "at most one live match per record" with a database constraint', weight: 3, level: 'must' },
        { id: 'line-identity', text: 'Gives every record a stable identity (file and line, plus a natural key across files)', weight: 2, level: 'must' },
        { id: 'supersede', text: 'Represents corrections as new revisions that supersede, and voids instead of deleting', weight: 2, level: 'senior' },
        { id: 'versioned-rules', text: 'Stores the rule set version with every run and match', weight: 2, level: 'senior' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: how files and ledger data enter, where raw input is kept, where parsing and matching run, where results live, and how operations staff reach them.',
      prompts: [
        'What is stored first when a file arrives, and why?',
        'How is the matching work divided so that it can run in parallel safely?',
        'When does matching for a given day start?',
      ],
      reference:
        'An **ingestion gateway** receives files and, before anything else, writes the unmodified bytes to an **immutable, versioned object store** and registers the file with its checksum. Everything downstream can be rebuilt from that archive.\n\n**Parser workers** stream each file, validate header and trailer totals, and bulk-load canonical records. A file is visible to matching only when it is completely loaded and its totals tie out; a file that fails is quarantined as a whole. Ledger entries arrive continuously through change data capture and are normalised the same way.\n\nA **run coordinator** tracks completeness per source, account and business date. When both sides of a scope are present, or at the cutoff, it publishes **work items keyed by account, currency and value-date window**. No match can cross those boundaries, so the items are independent.\n\n**Matching workers** take a work item, apply the versioned rules in a fixed order to the unmatched records of that scope, and write matches and breaks in one transaction. During the day the same workers match incrementally as records arrive; the daily run is the authoritative pass.\n\nOperations staff use a **case service** behind the gateway. It writes resolutions to the primary and serves reports from a replica. It is the only path by which a person changes anything.\n\nA scheduled batch over a data lake, or set-based SQL inside one database, are sound alternatives at other scales; see the variants.',
      rubric: [
        { id: 'raw-first', text: 'Stores the raw file immutably before parsing, so everything can be reprocessed', weight: 3, level: 'must' },
        { id: 'atomic-file', text: 'Makes a file visible to matching only when fully loaded and validated', weight: 2, level: 'must' },
        { id: 'partitioned-work', text: 'Divides matching into independent scopes that cannot share a match', weight: 3, level: 'senior' },
        { id: 'completeness-gate', text: 'Starts matching for a scope based on completeness of both sides or a cutoff', weight: 2, level: 'senior' },
        { id: 'single-human-path', text: 'Routes all human changes through one audited service', weight: 1, level: 'senior' },
      ],
    },
    technology: {
      brief: 'Choose technologies for the raw archive, the reconciliation store, work distribution and the matching engine. Justify each against an alternative.',
      prompts: [
        'Which store carries the correctness constraints, and why that one?',
        'How do you parse a multi-gigabyte XML statement?',
        'How are rules expressed so that they are deterministic and reviewable?',
      ],
      reference:
        '- **Object storage with versioning and object lock** (write once, read many) for raw files: cheap for years of retention and resistant to modification.\n- **PostgreSQL** for records, matches, breaks and cases: the guarantees rest on unique and partial unique indexes and on transactions. Declarative partitioning by value date keeps recent data fast and makes archiving a partition operation. Bulk loads use `COPY`.\n- **Kafka** for file-arrived events, ledger change capture and work items. Keying work items by scope sends a scope to one worker at a time. A job table polled with `FOR UPDATE SKIP LOCKED` is a simpler alternative at this message rate.\n- **Streaming parsers** (StAX for `camt.053`, line readers for delimited files): a multi-gigabyte statement must never be loaded as a document tree.\n- **Rules as data**, not code scattered through the service: an ordered list of declarative rules (join keys, tolerances, grouping keys) stored as an approved, immutable version. Candidates are ordered by a stable key, so ties resolve the same way every time; rules never read the clock or depend on arrival order.\n- **A distributed batch engine** (Spark) is the alternative for the matching step when volumes are an order of magnitude higher or a data platform already exists.\n- A commercial reconciliation product is a real option; building is justified by unusual matching logic or tight integration with an in-house ledger.',
      rubric: [
        { id: 'constraints-store', text: 'Chooses the results store for its constraints and transactions', weight: 2, level: 'must' },
        { id: 'worm', text: 'Uses write-once storage for raw input', weight: 2, level: 'must' },
        { id: 'streaming-parse', text: 'Parses large files as a stream', weight: 1, level: 'senior' },
        { id: 'rules-data', text: 'Expresses rules as versioned data with stable ordering, free of clock and arrival-order dependence', weight: 3, level: 'senior' },
        { id: 'buy', text: 'Considers buying or a batch engine as alternatives', weight: 1, level: 'staff' },
      ],
    },
    scaling: {
      brief: 'Explain how ingestion and matching scale, with attention to the largest accounts and the hardest rule types.',
      prompts: [
        'How do you avoid comparing every external record with every ledger record?',
        'One settlement account holds most of the volume: how do you parallelise it?',
        'Which rule type can explode in cost, and how do you bound it?',
      ],
      reference:
        '**Blocking.** A match never crosses account or currency and rarely spans more than a few value dates, so the problem is cut into scopes by those keys. Inside a scope the exact pass is a hash join on the normalised reference: linear in the number of records.\n\n**Funnel.** Rules run from cheap and strict to expensive and loose. The exact pass typically removes the great majority of records; tolerance and grouping passes see only the residue, so their higher cost per record applies to a small set.\n\n**Hot account.** Sub-partition the largest account by value date and by a hash of the reference for the exact pass, which is safe because an exact match shares its reference. The residue is then small enough for one worker per value-date window.\n\n**One-to-many.** With a grouping key (settlement batch id, payout reference) it is a group-by and a comparison of sums. Without one it becomes a subset-sum search, which grows exponentially. Bound it: limit candidate count and combination size, set a time budget, and hand what remains to a human as a break.\n\n**Ingestion** scales by file: parsers are stateless, and a large file can be split into ranges after its header is read. The database is the shared limit: load with `COPY` into date partitions and keep indexes on the hot tables few.\n\n**Old data** moves to cheaper storage by detaching partitions once all breaks in them are closed.',
      rubric: [
        { id: 'blocking', text: 'Partitions the problem by keys a match cannot cross, and joins on keys within a partition', weight: 3, level: 'must' },
        { id: 'funnel', text: 'Orders rules from strict and cheap to loose and expensive, so costly rules see only the residue', weight: 2, level: 'senior' },
        { id: 'hot-account', text: 'Sub-partitions the dominant account in a way that cannot split a match', weight: 2, level: 'senior' },
        { id: 'subset-sum', text: 'Recognises unkeyed one-to-many matching as combinatorial and bounds it', weight: 2, level: 'staff' },
      ],
    },
    consistency: {
      brief: 'State the guarantees around reruns, concurrent work and late or corrected input.',
      prompts: [
        'A run is executed twice for the same scope: what changes the second time?',
        'A corrected file replaces records that were already matched: what happens to those matches?',
        'An analyst and an automatic rerun touch the same record at the same moment: who wins?',
      ],
      reference:
        '- **Reruns are idempotent and incremental.** A run considers the unmatched, non-superseded records of its scope. Live matches are left alone. With unchanged inputs the second run finds nothing to do. Deterministic rules plus the unique constraints on live matches and open breaks make a repeated write a no-op, not a duplicate.\n- **One writer per scope.** Work items are keyed by scope, and the worker also takes a lock on the scope row for the transaction, so two runs cannot interleave on the same records.\n- **Corrections.** A superseding revision voids any live match of the old revision, with the reason recorded, and returns the counterpart to the unmatched pool. The next run for that scope matches again. An analyst sees the history: matched, voided by correction, re-matched.\n- **Manual decisions outrank automation.** A manual match is a live match like any other, so reruns skip its records. It is voided only by a person or by a correction of one of its records, and then the case is reopened, not silently changed.\n- **Human against machine.** Resolutions carry the version of the break; the database constraint on live matches decides a true race. The loser gets a conflict and looks again.\n- **Late files.** Until both sides of a scope are complete, unmatched records are *pending*, not breaks. At the cutoff they become breaks of class "timing", which the next run closes automatically when the counterpart arrives.\n- **Reports** are read from a consistent snapshot, and sign-off is stored with the run it refers to.',
      rubric: [
        { id: 'idempotent-rerun', text: 'Explains why a repeated run changes nothing: determinism plus constraints', weight: 3, level: 'must' },
        { id: 'void-rematch', text: 'Voids and re-evaluates matches whose inputs were corrected, keeping the history', weight: 2, level: 'senior' },
        { id: 'manual-wins', text: 'Preserves manual decisions across reruns', weight: 2, level: 'senior' },
        { id: 'pending-vs-break', text: 'Does not raise breaks for a scope whose counterpart input has not arrived', weight: 2, level: 'senior' },
        { id: 'scope-lock', text: 'Prevents concurrent runs on one scope', weight: 1, level: 'staff' },
      ],
    },
    failure: {
      brief: 'Walk through failures of input, of processing and of the rules themselves.',
      prompts: [
        'A file is malformed halfway through: what is loaded?',
        'An expected file never arrives: who finds out, and when?',
        'A rule turns out to have matched wrongly for a week: how do you recover?',
      ],
      reference:
        '- **Malformed or truncated file:** nothing from it reaches matching. The file is quarantined whole, the source is alerted, and the raw bytes stay in the archive as evidence. Loading the good half would break the control totals.\n- **Control totals do not tie:** same treatment. The file is not trusted.\n- **Missing file:** an expected-arrival calendar per source raises an alert when a file is overdue. Absence produces no error by itself, so it has to be watched for explicitly. Statement sequence numbers reveal a gap.\n- **Parser crash mid-load:** the file is not marked loaded; the retry skips lines already present, by the unique key on file and line, or reloads within one transaction.\n- **Worker crash:** the work item is redelivered; see consistency.\n- **Ledger feed lagging:** the completeness gate holds the affected scopes; matching early would raise false breaks.\n- **Wrong rule:** approve a corrected rule set version; void the matches the faulty rule created (they are identifiable by rule id and version); rerun the affected scopes. Manual decisions are untouched. The audit trail shows both the wrong matches and their reversal.\n- **Database unavailable:** ingestion still archives raw files; processing resumes from the archive.\n- **Deadline at risk:** report "incomplete as of cutoff" with the open scopes named. Never sign off on partial input as if it were complete.',
      rubric: [
        { id: 'quarantine', text: 'Rejects a bad file as a whole and keeps the raw bytes', weight: 2, level: 'must' },
        { id: 'absence', text: 'Detects missing files and sequence gaps actively', weight: 2, level: 'senior' },
        { id: 'rule-rollback', text: 'Can void and redo the results of a faulty rule version without touching manual work', weight: 3, level: 'senior' },
        { id: 'late-not-wrong', text: 'Prefers an explicit "incomplete" over a wrong sign-off', weight: 2, level: 'must' },
        { id: 'archive-recovery', text: 'Can rebuild processing state from the raw archive', weight: 1, level: 'staff' },
      ],
    },
    security: {
      brief: 'Consider fraud and error by insiders as well as outsiders. This system is itself a control.',
      prompts: [
        'How do you know a statement file really came from the bank and was not altered?',
        'How could an insider use this platform to hide a missing payment?',
        'Who is allowed to change matching rules?',
      ],
      reference:
        '- **Authenticity of input:** files arrive over authenticated channels and, where the source supports it, are signed; the signature is verified and the checksum recorded before archiving. A forged or edited statement could make a theft reconcile.\n- **Segregation of duties:** the person who requests a write-off or a manual match beyond tolerance cannot approve it. People who can post to the ledger do not resolve breaks about their own postings. Enforced by the service, not by convention.\n- **Rules are a control surface:** widening a tolerance hides differences. Rule sets are versioned, need approval, and their effect on match rates is monitored.\n- **Immutability:** the application role has no update or delete right on records, raw files or audit events. The audit trail is hash-chained, and the latest hash is periodically anchored outside the database.\n- **Least privilege and data protection:** account numbers and counterparty names are masked in the user interface and logs by default; access is scoped by entity or account; storage is encrypted; every read of sensitive detail is logged.\n- **No direct database access for operations staff.** Corrections to data go through the service so they leave a trail.\n- **Retention and deletion** follow financial record-keeping duties, which usually override erasure requests for these records.',
      rubric: [
        { id: 'authenticity', text: 'Verifies the origin and integrity of files before trusting them', weight: 2, level: 'must' },
        { id: 'sod', text: 'Enforces segregation of duties in the service', weight: 3, level: 'must' },
        { id: 'rules-control', text: 'Treats rule and tolerance changes as privileged, approved changes', weight: 2, level: 'senior' },
        { id: 'tamper-evidence', text: 'Makes inputs and audit trail tamper-evident and removes update rights', weight: 2, level: 'senior' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure, both for the pipeline and for the business outcome.',
      prompts: [
        'Which single number best shows that something upstream changed?',
        'How do you express the risk held in open breaks?',
        'How do you verify the platform\'s own completeness?',
      ],
      reference:
        '- **File arrivals against the calendar:** late, missing, duplicate, corrected, quarantined, per source.\n- **Control totals:** records and sums per file against trailer; records loaded against records in a terminal state per run. The second is the platform\'s own completeness check and should alert on any difference.\n- **Automatic match rate per source and per rule.** A sudden drop is the best early signal that a provider changed a format or reference scheme, or that a rule regressed. A sudden rise after a rule change deserves the same suspicion.\n- **Breaks:** count and **monetary value** by class and age bucket; the oldest open break; inflow against resolution rate; share closed automatically as timing differences.\n- **Unreconciled balance per account:** ledger balance minus statement balance, explained by open breaks. An unexplained remainder is an alarm.\n- **Timeliness:** time from file arrival to run completion, against the cutoff.\n- **Pipeline:** queue depth, worker throughput, hot-scope duration, bulk load rate, replica lag, dead-lettered work items.\n- **People:** queue per team, time to first touch, approvals waiting.\n- **Audit:** periodic verification of the hash chain.',
      rubric: [
        { id: 'match-rate', text: 'Tracks automatic match rate per source and rule as a change detector', weight: 2, level: 'must' },
        { id: 'value-age', text: 'Reports breaks by value and age, not only by count', weight: 2, level: 'must' },
        { id: 'self-check', text: 'Verifies the platform\'s own completeness with control totals per run', weight: 3, level: 'senior' },
        { id: 'arrivals', text: 'Monitors expected file arrivals', weight: 1, level: 'senior' },
        { id: 'balance', text: 'Monitors the unexplained balance difference per account', weight: 2, level: 'staff' },
      ],
    },
    cost: {
      brief: 'Discuss the cost drivers and what you would build differently at a tenth of the volume.',
      prompts: [
        'What is the largest cost of this platform over five years?',
        'How do you keep years of data affordable?',
        'When is one database with SQL jobs enough?',
      ],
      reference:
        'The largest cost is **people**, not infrastructure. Dozens of analysts work the breaks, so effort spent on reference normalisation, better grouping keys from providers, automatic closure of timing differences and good case tooling repays itself faster than any compute optimisation.\n\n**Storage** is driven by retention. Raw files at about 17 GB a day (assuming about 400 bytes per external record: 43.2 million × 400 bytes ≈ 17 GB) come to roughly 44 TB over seven years, which is inexpensive in cold object storage. The relational store is the costly tier: keep recent partitions hot, and detach and archive partitions whose breaks are all closed.\n\n**Compute** is bursty: workers can scale to near zero outside the batch windows.\n\nAt a tenth of the volume, a **single PostgreSQL instance** with staging tables, set-based SQL matching and a scheduler is enough, and its transactional simplicity is a real advantage: load and match can share a transaction. Keep the same principles: raw archive, file identity, constraints, versioned rules.\n\nA purchased product replaces most of the build for standard matching; integration, rule configuration and audit requirements still need engineering.',
      rubric: [
        { id: 'people-cost', text: 'Identifies analyst effort as the dominant cost and invests in match rate and tooling', weight: 2, level: 'senior' },
        { id: 'tiering', text: 'Tiers storage by age and keeps the relational store small', weight: 2, level: 'must' },
        { id: 'simpler', text: 'Describes the single-database version and when it suffices', weight: 2, level: 'must' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Records per day, each side (ledger and external)', value: '43,200,000' },
      { label: 'Intraday feed peak-to-average ratio', value: '4' },
      { label: 'Daily batch window after the last file arrives', value: '2 hours' },
      { label: 'Throughput of one matching worker', value: '1,500 external records/second' },
      { label: 'Simple comparisons a single core performs', value: '100,000,000 per second' },
      { label: 'Records left unmatched by automatic rules', value: '0.2% of external records' },
      { label: 'Unmatched records that resolve automatically the next day (timing)', value: '90%' },
    ],
    steps: [
      {
        id: 'intraday-peak',
        prompt: 'What is the peak rate of the intraday ledger feed?',
        unit: 'records/second',
        expected: 2000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '43,200,000 records ÷ 86,400 seconds = 500 records/second on average. 500 × 4 = **2,000 records/second** at peak.',
      },
      {
        id: 'batch-throughput',
        prompt: 'What matching throughput is needed to process one day of external records inside the batch window?',
        unit: 'records/second',
        expected: 6000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '2 hours = 7,200 seconds. 43,200,000 ÷ 7,200 = **6,000 records/second**. At 1,500 records/second per worker that is 4 workers with no headroom; provision more, since a rerun or a late file competes for the same window.',
      },
      {
        id: 'all-pairs',
        prompt: 'If every external record were compared with every ledger record of the day on one core, how long would it take?',
        unit: 'days',
        expected: 216,
        fullWithinPct: 10,
        partialWithinFactor: 3,
        worked: '43,200,000 × 43,200,000 = 1.866 × 10^15 comparisons. ÷ 100,000,000 per second = 18,662,400 seconds. ÷ 86,400 = **216 days**. Matching has to be a keyed join within small partitions.',
      },
      {
        id: 'manual-breaks',
        prompt: 'How many breaks per day are left for people to investigate?',
        unit: 'breaks/day',
        expected: 8640,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '43,200,000 × 0.2% = 86,400 unmatched records. 90% close automatically as timing differences, leaving 10%: **8,640 breaks/day**. At about 120 per analyst per day that is 72 analysts.',
      },
    ],
  },

  variants: [
    {
      id: 'partitioned-workers',
      title: 'Immutable archive, event-driven ingestion, partitioned matching workers',
      graph: {
        nodes: [
          { id: 'banks', kind: 'external', label: 'Banks (statement files)', pos: [0, 0] },
          { id: 'providers', kind: 'external', label: 'Payment providers (settlement files, API)', pos: [0, 120] },
          { id: 'ingest-svc', kind: 'service', label: 'Ingestion gateway (SFTP, API pull)', instances: 2, pos: [220, 0] },
          { id: 'raw', kind: 'object-storage', label: 'Raw file archive (versioned, write once)', pos: [440, 0] },
          { id: 'parser', kind: 'worker', label: 'Parser and normaliser workers', instances: 6, pos: [660, 0] },
          { id: 'ledger-db', kind: 'sql-db', label: 'Ledger DB (internal system of record)', pos: [220, 240] },
          { id: 'kafka', kind: 'kafka', label: 'Kafka (file arrived, ledger entries, work items)', instances: 3, pos: [660, 120] },
          { id: 'coordinator', kind: 'service', label: 'Run coordinator (completeness, schedules)', instances: 2, pos: [880, 0] },
          { id: 'matcher', kind: 'worker', label: 'Matching workers (one scope at a time)', instances: 8, pos: [880, 120] },
          { id: 'recon-db', kind: 'sql-db', label: 'Reconciliation DB (records, matches, breaks, cases, audit)', pos: [1100, 120] },
          { id: 'recon-replica', kind: 'replica', label: 'Read replica (reports)', pos: [1320, 120] },
          { id: 'client', kind: 'client', label: 'Operations staff', pos: [660, 360] },
          { id: 'gw', kind: 'api-gateway', label: 'Internal gateway (SSO, roles)', instances: 2, pos: [880, 360] },
          { id: 'case-svc', kind: 'service', label: 'Case and reporting service', instances: 3, pos: [1100, 360] },
          { id: 'mon', kind: 'monitoring', label: 'Arrivals, match rate, break ageing', pos: [440, 360] },
        ],
        edges: [
          { id: 'e1', from: 'banks', to: 'ingest-svc', kind: 'sync', label: 'SFTP / API' },
          { id: 'e2', from: 'providers', to: 'ingest-svc', kind: 'sync' },
          { id: 'e3', from: 'ingest-svc', to: 'raw', kind: 'sync', label: 'store bytes and checksum first' },
          { id: 'e4', from: 'ingest-svc', to: 'kafka', kind: 'async-publish', label: 'file arrived' },
          { id: 'e5', from: 'kafka', to: 'parser', kind: 'consume', label: 'files and ledger entries' },
          { id: 'e6', from: 'parser', to: 'raw', kind: 'sync', label: 'stream file' },
          { id: 'e7', from: 'parser', to: 'recon-db', kind: 'sync', label: 'bulk load, unique (file, line)' },
          { id: 'e8', from: 'ledger-db', to: 'kafka', kind: 'cdc', label: 'ledger entries' },
          { id: 'e9', from: 'coordinator', to: 'recon-db', kind: 'sync', label: 'completeness per scope' },
          { id: 'e10', from: 'coordinator', to: 'kafka', kind: 'async-publish', label: 'work items keyed by scope' },
          { id: 'e11', from: 'kafka', to: 'matcher', kind: 'consume' },
          { id: 'e12', from: 'matcher', to: 'recon-db', kind: 'sync', label: 'matches + breaks, one transaction per scope' },
          { id: 'e13', from: 'recon-db', to: 'recon-replica', kind: 'replication' },
          { id: 'e14', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e15', from: 'gw', to: 'case-svc', kind: 'sync' },
          { id: 'e16', from: 'case-svc', to: 'recon-db', kind: 'sync', label: 'work queue and resolutions (primary)' },
          { id: 'e17', from: 'case-svc', to: 'recon-replica', kind: 'sync', label: 'reports' },
          { id: 'e18', from: 'mon', to: 'matcher', kind: 'observes' },
          { id: 'e19', from: 'mon', to: 'ingest-svc', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Both a daily batch and intraday matching are needed, volumes are in the tens of millions of records a day, and matching logic is specific enough to own. The same workers and rules serve both modes, and one relational store carries the constraints.',
      tradeoffs:
        'Several moving parts to run: broker, workers, coordinator. The relational store is the shared limit for bulk loads and needs partition management. Skewed accounts need explicit sub-partitioning. Redelivery makes idempotent workers mandatory.',
    },
    {
      id: 'batch-lake',
      title: 'Scheduled distributed batch over a data lake',
      graph: {
        nodes: [
          { id: 'banks', kind: 'external', label: 'Banks', pos: [0, 0] },
          { id: 'providers', kind: 'external', label: 'Payment providers', pos: [0, 120] },
          { id: 'ingest-svc', kind: 'service', label: 'Ingestion gateway', instances: 2, pos: [220, 0] },
          { id: 'lake', kind: 'object-storage', label: 'Data lake (raw files, normalised tables by date, ledger extracts)', pos: [440, 120] },
          { id: 'ledger-db', kind: 'sql-db', label: 'Ledger DB', pos: [220, 240] },
          { id: 'scheduler', kind: 'service', label: 'Workflow scheduler', pos: [660, 0] },
          { id: 'batch', kind: 'worker', label: 'Distributed batch job (normalise, join, classify)', instances: 20, pos: [660, 120] },
          { id: 'results-db', kind: 'sql-db', label: 'Results DB (matches, breaks, cases, audit)', pos: [880, 120] },
          { id: 'results-replica', kind: 'replica', label: 'Standby', pos: [1100, 120] },
          { id: 'client', kind: 'client', label: 'Operations staff', pos: [440, 360] },
          { id: 'gw', kind: 'api-gateway', label: 'Internal gateway', instances: 2, pos: [660, 360] },
          { id: 'case-svc', kind: 'service', label: 'Case and reporting service', instances: 3, pos: [880, 360] },
        ],
        edges: [
          { id: 'e1', from: 'banks', to: 'ingest-svc', kind: 'sync' },
          { id: 'e2', from: 'providers', to: 'ingest-svc', kind: 'sync' },
          { id: 'e3', from: 'ingest-svc', to: 'lake', kind: 'sync', label: 'raw files' },
          { id: 'e4', from: 'ledger-db', to: 'lake', kind: 'cdc', label: 'ledger entries, by date' },
          { id: 'e5', from: 'scheduler', to: 'batch', kind: 'sync', label: 'start run when inputs are complete' },
          { id: 'e6', from: 'batch', to: 'lake', kind: 'sync', label: 'read inputs, write run output' },
          { id: 'e7', from: 'batch', to: 'results-db', kind: 'sync', label: 'publish matches and breaks per run' },
          { id: 'e8', from: 'results-db', to: 'results-replica', kind: 'replication' },
          { id: 'e9', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e10', from: 'gw', to: 'case-svc', kind: 'sync' },
          { id: 'e11', from: 'case-svc', to: 'results-db', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'Volumes of hundreds of millions of records a day, a daily cadence that satisfies the business, and an existing data platform. A run is a pure function from immutable input partitions to an output partition, which makes determinism and reruns natural: run it again and compare.',
      tradeoffs:
        'No intraday matching without a second, streaming path. Job start-up makes a small rerun for one account slow. Results must be published into the case database idempotently per run, and manual decisions made there must flow back as input to the next run, or the batch will re-open what people closed. Two technology stacks to staff.',
    },
    {
      id: 'single-database',
      title: 'One database, set-based SQL matching',
      graph: {
        nodes: [
          { id: 'banks', kind: 'external', label: 'Banks', pos: [0, 0] },
          { id: 'providers', kind: 'external', label: 'Payment providers', pos: [0, 120] },
          { id: 'ingest-svc', kind: 'service', label: 'Ingestion gateway', instances: 2, pos: [220, 0] },
          { id: 'raw', kind: 'object-storage', label: 'Raw file archive', pos: [440, 0] },
          { id: 'loader', kind: 'worker', label: 'Loader (parse, COPY into staging)', instances: 2, pos: [660, 0] },
          { id: 'ledger-db', kind: 'sql-db', label: 'Ledger DB', pos: [440, 240] },
          { id: 'matcher', kind: 'worker', label: 'Scheduled matching job (SQL per rule)', pos: [660, 240] },
          { id: 'recon-db', kind: 'sql-db', label: 'Reconciliation DB (staging, records, matches, breaks, cases)', pos: [880, 120] },
          { id: 'recon-standby', kind: 'replica', label: 'Standby', pos: [1100, 120] },
          { id: 'client', kind: 'client', label: 'Operations staff', pos: [440, 360] },
          { id: 'gw', kind: 'api-gateway', label: 'Internal gateway', pos: [660, 360] },
          { id: 'case-svc', kind: 'service', label: 'Case and reporting service', instances: 2, pos: [880, 360] },
        ],
        edges: [
          { id: 'e1', from: 'banks', to: 'ingest-svc', kind: 'sync' },
          { id: 'e2', from: 'providers', to: 'ingest-svc', kind: 'sync' },
          { id: 'e3', from: 'ingest-svc', to: 'raw', kind: 'sync' },
          { id: 'e4', from: 'loader', to: 'raw', kind: 'sync', label: 'poll for new files' },
          { id: 'e5', from: 'loader', to: 'recon-db', kind: 'sync', label: 'file load in one transaction' },
          { id: 'e6', from: 'matcher', to: 'ledger-db', kind: 'sync', label: 'extract new entries' },
          { id: 'e7', from: 'matcher', to: 'recon-db', kind: 'sync', label: 'INSERT ... SELECT joins per rule' },
          { id: 'e8', from: 'recon-db', to: 'recon-standby', kind: 'replication' },
          { id: 'e9', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e10', from: 'gw', to: 'case-svc', kind: 'sync' },
          { id: 'e11', from: 'case-svc', to: 'recon-db', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'Up to a few million records a day and a small team. Loading a file and matching a scope are each one database transaction, so partial states and redelivery mostly disappear. Exact and tolerance rules are natural joins.',
      tradeoffs:
        'Scales only vertically. Long matching transactions compete with analysts for the same database and generate replication lag. One-to-many matching without a grouping key is awkward in SQL. Rules written as SQL are harder to version, review and test than declarative rule data, and the temptation to edit them in place is strong.',
    },
  ],

  checks: [
    {
      id: 'external-to-store',
      title: 'Data from external sources can reach a durable database',
      check: { t: 'path', from: { kind: 'external' }, to: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'required',
      rationale: 'The platform exists to compare external records with internal ones. The diagram must show the external sources and a path by which their records arrive in a store that can enforce constraints.',
    },
    {
      id: 'ops-path',
      title: 'Operations staff reach the platform through a service',
      check: { t: 'path', from: { kind: 'client' }, to: { kind: 'service' } },
      severity: 'required',
      rationale: 'Breaks are resolved by people. Their actions need a service that enforces roles, approvals and the audit trail.',
    },
    {
      id: 'no-direct-load',
      title: 'External sources do not write into a database directly',
      check: { t: 'no-edge', from: { kind: 'external' }, to: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'anti-pattern',
      rationale: 'A file must be authenticated, archived, identified and validated before any of its records become data. A direct load skips all four.',
    },
    {
      id: 'no-direct-ops',
      title: 'Operations staff do not access stores directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'nosql-db', 'object-storage', 'kafka', 'rabbitmq'] } },
      severity: 'anti-pattern',
      rationale: 'A change made directly in a store leaves no audit event and bypasses segregation of duties. In a control system that is a finding by itself.',
    },
    {
      id: 'raw-archive',
      title: 'Raw input is kept in object storage',
      check: { t: 'count', sel: { kind: 'object-storage' }, min: 1 },
      severity: 'recommended',
      rationale: 'An immutable copy of exactly what was received makes reprocessing and audit possible. An append-only table can serve the same purpose at small scale.',
    },
    {
      id: 'background-matching',
      title: 'Parsing and matching run in background workers',
      check: { t: 'count', sel: { kind: 'worker' }, min: 1 },
      severity: 'recommended',
      rationale: 'Matching a day of records takes minutes to hours and must be restartable. It does not belong in a request handler.',
    },
    {
      id: 'store-redundant',
      title: 'The reconciliation store is replicated',
      check: { t: 'redundant', sel: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'recommended',
      rationale: 'Matches can be recomputed from the archive, but manual resolutions and the audit trail cannot.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'A missing file and a falling match rate produce no errors. They are only visible if someone measures arrivals and outcomes.',
    },
  ],

  injections: [
    {
      id: 'file-resent',
      kind: 'duplicate-financial-events',
      narrative:
        'A payment provider resends yesterday\'s settlement file under a new file name and with a new creation timestamp in its header. Of its 2.1 million lines, three have corrected amounts and the rest are identical to the first delivery. The first file was fully reconciled yesterday, and analysts already resolved 40 of its breaks by hand.',
      ask: 'Follow the resent file through your design. What is detected at which level? What happens to the three corrected lines, to yesterday\'s matches and to the 40 manual resolutions?',
      reference:
        '**File level.** The name is new and the checksum differs because of the header and three lines, so a check on name or checksum does not recognise it. It can be recognised as a *new version of a known file* by the provider\'s file id, or by source, business date and sequence. It is archived and registered as superseding the first.\n\n**Record level.** This is where duplicates must die. Every line has a natural key, the provider\'s transaction id. For the 2,099,997 unchanged lines the key and content equal the existing revision: no new record, no new match, nothing to do. Loading them again as new records would create 2.1 million "missing in ledger" breaks, or worse, match them against other ledger entries of the same amount.\n\n**The three corrections.** Same key, different content: a new revision is inserted and supersedes the old. If the old revision was in a live match, that match is voided with reason "superseded by correction", its ledger counterpart returns to the unmatched pool, and the scope is queued for a rerun. If the corrected amount now equals the ledger, an old amount-mismatch break closes automatically.\n\n**Manual resolutions.** Untouched unless one of their records is among the three. In that case the resolution is voided, the case reopened and the analyst notified; a person\'s decision about data that has changed must be taken again by a person.\n\n**Audit.** Both files stay in the archive. The trail shows the first result, the correction and the re-match.',
      rubric: [
        { id: 'two-levels', text: 'Deduplicates at record level by natural key, not only at file level', weight: 3, level: 'must' },
        { id: 'checksum-limit', text: 'Explains why file name and checksum do not catch this resend', weight: 2, level: 'must' },
        { id: 'supersede', text: 'Handles corrected lines as superseding revisions that void and requeue affected matches', weight: 3, level: 'senior' },
        { id: 'manual-kept', text: 'Preserves manual resolutions, reopening only those whose inputs changed', weight: 2, level: 'senior' },
        { id: 'both-kept', text: 'Keeps both files and the full history for audit', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Delete everything loaded from the first file and load the new one', why: 'It destroys yesterday\'s matches, the 40 manual resolutions and the audit trail of what was known when. The reconciliation that was signed off can no longer be reproduced.' },
        { text: 'Detect duplicates by amount, date and reference text', why: 'Legitimate repeated payments share all three. A heuristic that collapses them hides real transactions, which is the opposite of what a control should do.' },
        { text: 'Reject the file because yesterday is already reconciled', why: 'The three corrections are the truth. Refusing them leaves the platform agreeing with data the provider has withdrawn.' },
      ],
    },
    {
      id: 'stale-replica',
      kind: 'replication-lag',
      narrative:
        'During the morning batch, bulk loads and matching write heavily to the reconciliation database, and the read replica falls 12 minutes behind. The case service reads the analysts\' work queue from that replica. Analysts open breaks that the batch has already matched, two analysts work the same break, and the 09:00 sign-off report is generated while the replica is behind.',
      ask: 'Which of these effects is merely annoying and which is dangerous? What protects correctness in your design, and what do you change about the read path and the cause of the lag?',
      reference:
        '**What protects correctness.** A stale read cannot be allowed to become a wrong write. Resolutions are written to the primary and validated there: the break\'s version must match, and the partial unique index refuses a second live match for a record. An analyst acting on stale data gets a conflict, not a double match. That is annoying and safe. If your design lacked those constraints, this incident would corrupt data.\n\n**What is dangerous.** The **sign-off report**. It states that an account is reconciled as of a time, and it was computed from data 12 minutes old while the batch was still writing. It must be generated from the primary or from a replica confirmed to have replayed past the run\'s commit position, inside one snapshot, and it must record which run it reflects.\n\n**Read path.** Interactive work queues read from the primary; the volume is small. Replicas serve analytics and exports, which display a "data as of" time. Where a replica is used after a write, wait until it has replayed the write\'s log position (compare `pg_last_wal_replay_lsn()` on the replica with the position returned at commit) or fall back to the primary.\n\n**Cause of lag.** Very large transactions and index-heavy bulk loads are replayed slowly on a single apply process, and long report queries on the replica can pause replay. Load in bounded chunks, load into fresh partitions, give reporting its own replica, and alert on lag in seconds.\n\n**Work assignment.** Claiming a break is a write on the primary, so two analysts cannot own the same one.',
      rubric: [
        { id: 'constraints-hold', text: 'Shows that writes are validated on the primary so stale reads cause conflicts, not corruption', weight: 3, level: 'must' },
        { id: 'sign-off', text: 'Identifies the sign-off report as the dangerous effect and ties it to a consistent, sufficiently fresh snapshot', weight: 3, level: 'senior' },
        { id: 'read-routing', text: 'Routes interactive work to the primary or enforces a replay position on the replica', weight: 2, level: 'senior' },
        { id: 'lag-cause', text: 'Addresses why the replica lags (large transactions, replay conflicts) and not only the symptom', weight: 2, level: 'staff' },
        { id: 'as-of', text: 'Shows users the age of the data they are looking at', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Switch the replica to synchronous replication', why: 'Synchronous commit by default waits for the standby to persist the log, not to apply it, so reads can still be stale. It also slows every bulk load. PostgreSQL has a stricter apply mode, at a cost the batch cannot afford.' },
        { text: 'Have the matching workers read candidates from the replica to relieve the primary', why: 'Workers would then match against records that are already matched or superseded. The constraints would reject the writes, turning the batch into a storm of conflicts and retries.' },
        { text: 'Add a cache in front of the work queue', why: 'It adds a second layer of staleness on top of the first and does nothing about the report.' },
      ],
    },
    {
      id: 'backlog-flood',
      kind: 'traffic-10x',
      narrative:
        'A bank\'s file service was down for several days. On the last day of the month it delivers all missing statements within an hour, not in business-date order, at the same time as the providers\' month-end peak. About 432 million records arrive, ten times a normal day. The business cutoff for today\'s reconciliation is in two hours.',
      ask: 'What saturates first? In what order do you process, and what do you tell the business? What must you make sure does not happen to the analysts?',
      reference:
        'Clearing 432 million records in two hours would need 60,000 records per second, about 40 workers. Workers can be added; the **reconciliation database** cannot absorb ten times the bulk-load and write rate, and the dominant account\'s scopes are ten times larger. The pipeline should bend, not break:\n\n- **Archive everything immediately.** Storing raw files is cheap and makes the rest a scheduling question. The queue absorbs the backlog.\n- **Prioritise explicitly.** Today\'s scopes for the accounts with a cutoff go first; the backlog days follow oldest first. Different business dates are different scopes, so out-of-order arrival does not affect results, only sequence checks, which should report gaps until the days in between are loaded.\n- **Protect the database.** Limit concurrent bulk loads, load into separate date partitions, and scale workers only while database latency stays healthy.\n- **Hold the completeness gate.** The largest risk is matching a day whose other side is not loaded yet: hundreds of thousands of false breaks would flood the analysts and bury the real ones. Unmatched records of incomplete scopes stay pending.\n- **Tell the business the truth early:** today\'s accounts will be signed off on time, the backlog days by a stated later time, and they are marked incomplete until then.\n\nAfterwards: rehearse backlog recovery, and agree priorities in advance so they are not negotiated during the incident.',
      rubric: [
        { id: 'db-first', text: 'Identifies the shared database and the hot account, not the stateless workers, as the limit', weight: 2, level: 'must' },
        { id: 'buffer', text: 'Archives first and lets the queue absorb the backlog', weight: 2, level: 'must' },
        { id: 'priority', text: 'Chooses an explicit processing order tied to business deadlines', weight: 2, level: 'senior' },
        { id: 'no-false-breaks', text: 'Keeps the completeness gate so partial input does not flood analysts with false breaks', weight: 3, level: 'senior' },
        { id: 'communicate', text: 'Reports incomplete scopes as incomplete instead of signing off late data as done', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Scale the matching workers to 40 and let them run', why: 'Forty workers bulk-writing into one database push it into lock and I/O contention, slow every scope including today\'s, and widen replication lag. Throughput goes down.' },
        { text: 'Relax the tolerance rules temporarily to raise the match rate and finish sooner', why: 'Looser rules produce wrong matches that hide real differences, at month end, when they matter most. Speed bought with correctness defeats the control.' },
        { text: 'Run matching on whatever has been loaded so far to show progress', why: 'Scopes with one side missing turn every record into a break. Analysts spend the day closing noise, and the timing-difference statistics are polluted for weeks.' },
      ],
    },
    {
      id: 'matched-not-acked',
      kind: 'processed-not-committed',
      narrative:
        'A matching worker finishes a scope: it commits 180,000 matches and 300 breaks to the reconciliation database. Before it acknowledges the work item to the broker, its node is drained and the process is killed. The work item is delivered to another worker, which starts the same scope again.',
      ask: 'What does the second execution do, step by step, in your design? Which mechanisms make the outcome correct, and what would the outcome be without them? What if the order of the two steps were reversed?',
      reference:
        '**With the reference design.** The second worker locks the scope row and reads the scope\'s *unmatched, non-superseded* records. The 180,000 matched pairs are no longer candidates. It finds the same 300 unmatched records, tries to open breaks, and the unique constraint on open breaks per record turns each insert into a no-op. It commits an empty change and acknowledges. Result: identical to a single execution.\n\nThree mechanisms, any one of which would catch most of it, together catch all of it:\n\n1. **Incremental selection:** only unmatched records are inputs.\n2. **Determinism:** the same inputs and rule version propose the same matches, so even a full re-evaluation agrees with the first.\n3. **Constraints:** the partial unique index on live match members and the unique open break per record reject any duplicate the application would write.\n\nA processed-work-item row written in the same transaction as the results lets the worker skip the whole scope cheaply.\n\n**Without them.** If the worker selected all records and inserted blindly: 180,000 duplicate matches, each record matched twice, 300 duplicate breaks, and match counts that no longer tie to control totals. If matching were not deterministic, the second run could pair records differently, and one external record would be matched to two different ledger entries.\n\n**Reversed order** (acknowledge, then commit): a crash in between loses the scope silently. Nothing is redelivered. Only the completeness check, every loaded record in a terminal state per run, would reveal it, which is one reason that check exists.',
      rubric: [
        { id: 'walkthrough', text: 'Walks through the second execution and shows it produces no change', weight: 2, level: 'must' },
        { id: 'constraints', text: 'Relies on database constraints, not only application checks, to reject duplicate matches and breaks', weight: 3, level: 'must' },
        { id: 'determinism', text: 'Connects determinism to safe re-execution', weight: 2, level: 'senior' },
        { id: 'reverse', text: 'Explains what acknowledging first would lose and how it would be detected', weight: 2, level: 'senior' },
        { id: 'scope-lock', text: 'Prevents the two executions from overlapping on the same scope', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Have the second worker delete the scope\'s results and start over', why: 'Between the first commit and the redelivery an analyst may already have resolved one of the 300 breaks. Deleting results discards human decisions and audit history.' },
        { text: 'Rely on the broker\'s exactly-once setting to prevent the redelivery', why: 'The broker cannot make its acknowledgement atomic with a commit in another database. Redelivery after a crash is the designed behaviour.' },
        { text: 'Check "does this match already exist?" before each insert', why: 'Without a constraint the check and the insert are separate steps. If the first worker is not dead but slow, both workers pass the check and both insert.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'The operations team wants a new tolerance rule that would have matched many of last month\'s breaks automatically. Do you apply it to history?',
      difficulty: 'advanced',
      keyPoints: [
        'Rule sets are versioned with an effective date; a new version does not silently change past results',
        'Signed-off periods stay as they were reported; re-evaluating them changes figures someone already attested to',
        'Open breaks can be re-evaluated under the new version, as a new run that records it',
        'Dry-run the new rule set against history first and review what it would match, especially matches a human previously rejected',
        'A wider tolerance is a risk decision that needs an approver outside the team that benefits from fewer breaks',
      ],
    },
    {
      prompt: 'Three days after an automatic match, an analyst shows it paired the wrong two payments of the same amount. How is it unwound, and how do you stop it recurring?',
      difficulty: 'advanced',
      keyPoints: [
        'Void the match with a reason and actor; both records return to the unmatched pool and breaks open with their original age',
        'Check for the mirror image: if A was wrongly matched to B, the true partners of A and B are probably sitting in breaks or in another wrong match',
        'Find the rule and version that made the match and query for other matches with the same ambiguity',
        'Change the rule so that ambiguous candidates (several equal candidates, no distinguishing reference) are not auto-matched but raised as a suggested match for confirmation',
        'If the period was signed off, the correction is reported as a post-sign-off adjustment, not rewritten history',
      ],
    },
    {
      prompt: 'An external auditor asks you to prove that nothing received from the bank last year was dropped or altered by your platform. What do you show?',
      difficulty: 'expert',
      keyPoints: [
        'The raw archive under write-once retention, with checksums recorded at receipt and verified now',
        'Statement sequence numbers without gaps, and opening balance equal to the previous closing balance across the year',
        'Per file: trailer totals equal loaded totals; per run: every loaded record is in exactly one terminal state',
        'The hash-chained audit trail, with anchors stored outside the system, verified end to end',
        'Reproducibility: rerun a sampled day from the archive with the recorded rule version and obtain the same matches',
        'Access controls: who could have changed data, and evidence that the application role cannot update or delete',
      ],
    },
    {
      prompt: "Matching rules move from a hand-written engine to a new rules engine. How do you roll the new rules out without a month of wrong matches?",
      difficulty: 'advanced',
      keyPoints: [
        "Run the new engine in shadow on the same input, writing to separate tables and never opening breaks for analysts, and compare its matches and breaks with the old engine pair by pair; tie-breaking between equal candidates is deterministic, or the comparison is per scope, so valid alternatives are not flagged as regressions",
        "Every difference is classified: a fix, an intended change, or a regression; only explained differences are accepted",
        "Switch rule sets per counterparty or account group, each with a rule version recorded on every match so results stay explainable",
        "Keep the old engine able to rerun a day until the new one has closed a full month-end, preserve manual resolutions, and never rematch closed periods silently",
      ],
    },
  ],
  references: [
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 12, Aiming for Correctness (end-to-end argument, idempotence, auditing)' },
    { title: 'ISO 20022: Bank-to-Customer Cash Management messages', kind: 'spec', locator: 'camt.053 Bank to Customer Statement' },
    { title: 'PostgreSQL documentation: Partial Indexes', url: 'https://www.postgresql.org/docs/current/indexes-partial.html', kind: 'official' },
    { title: 'PostgreSQL documentation: Table Partitioning', url: 'https://www.postgresql.org/docs/current/ddl-partitioning.html', kind: 'official' },
    { title: 'PostgreSQL documentation: COPY', url: 'https://www.postgresql.org/docs/current/sql-copy.html', kind: 'official' },
    { title: 'Amazon S3 documentation: Using S3 Object Lock', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html', kind: 'official' },
    { title: 'Microservices.io: Transactional outbox pattern', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
