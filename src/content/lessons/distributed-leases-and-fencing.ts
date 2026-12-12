import { code, defineLessons } from '../define'

/**
 * Leases, paused owners and fencing tokens. The timeline in the diagram and the worked example
 * is one deterministic interleaving; the exercise replays the same shape on a virtual clock.
 * Claims are taken from Kleppmann (2016) and the Chubby paper (Burrows, 2006, Section 2.4).
 */
export default defineLessons([
  {
    id: 'distributed-leases-and-fencing',
    title: 'Leases and fencing tokens: why a paused owner needs a check at the resource',
    objectives: [
      { concept: 'coordination-basics', objective: 'co-leader' },
      { concept: 'coordination-basics', objective: 'co-fencing' },
    ],
    level: 3,
    prerequisites: ['replication', 'idempotency'],
    minutes: 45,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['replication', 'idempotency'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: what stops a late write',
        items: [{ kind: 'question', id: 'distsys-consensus-008' }],
      },
      {
        id: 'leases-explained',
        type: 'explanation',
        title: 'Leases, paused owners and fencing tokens',
        depths: {
          refresher: [
            '- A **lease** is a lock with an expiry. If the holder crashes, the lease runs out and someone else can take over without waiting for a human.',
            '- An **ownership token** (a random value or the holder id) lets the holder renew or release only its own lease.',
            '- A holder can **pause** (a stop-the-world GC, a stalled VM, a long page fault) past its expiry and then act as if it still held the lease.',
            '- Renewing the lease, or checking ownership just before writing, runs **before** the pause, so neither closes the gap between the check and the write.',
            '- A **fencing token** is a number that grows with every grant. The **protected resource** remembers the largest token it has accepted and rejects lower ones.',
            '- Fencing protects only resources that check the token. Other side effects need an **idempotency key** for the business operation.',
          ].join('\n'),
          foundational: [
            'Some work must be done by one worker at a time: one scheduler shard, one writer of a settlement total, one leader that assigns jobs. A lock would do, except that a crashed holder would keep it forever. So the lock service gives out a **lease**: the holder owns the work until an expiry time and keeps it by renewing it, for example every few seconds. If it stops renewing, the lease expires and another worker is granted it.',
            '',
            'The trouble is that "stops renewing" covers two very different situations. The holder may have crashed, which is what the expiry is for. Or the holder may be **paused**: a stop-the-world garbage collection, a virtual machine that was descheduled, a process stopped by a signal. A paused process does not know it was paused. When it resumes, it continues from the next line of code, still believing it holds the lease, and it writes. Meanwhile the lease expired and a second worker was granted it and wrote. The first worker\'s late write overwrites the second\'s.',
            '',
            'The obvious fixes do not work:',
            '',
            '- **Renew more often.** The renewal is code that runs in the same process. While the process is paused, it does not renew either.',
            '- **Check the lease just before writing.** The check runs, succeeds, and then the pause happens between the check and the write, or while the request is on the network. Kleppmann puts it plainly: "You cannot fix this problem by inserting a check on the lock expiry just before writing back to storage."',
            "- **Check the holder's name.** A worker restarted under the same name, or two threads of one process, report the same name with different leases.",
            '',
            'What does work is a check made by the resource itself, at the moment it applies the write. The lease service increases a **fencing token** every time it grants the lease. The worker sends its token with every write. The resource remembers the largest token it has accepted and rejects any write with a lower one, because a lower token means a newer lease has already been used.',
          ].join('\n'),
          mechanism: [
            '**Lease expiry and renewal.** A lease is granted for a duration, and the holder may renew it before it ends. The lease service decides expiry by its own clock; the holder can only estimate it with its own clock, so it should stop working some margin before it believes the lease ends. That margin covers clock drift, not pauses: no margin bounds a pause.',
            '',
            '**Ownership token versus fencing token.** These solve different problems:',
            '',
            '- The **ownership token** answers "is this my lease?". Renewal and release use it so that a slow holder cannot renew or delete a lease that now belongs to someone else (with a single Redis instance: `SET key <random> NX PX <ttl>` to acquire, and a script that deletes only if the value is still yours).',
            '- The **fencing token** answers "is this write older than one already applied?". It must be **ordered**: a random value cannot be compared, and a holder name is not even unique. It must also be **monotonic across grants**, including grants that never wrote anything, so it skips numbers.',
            '',
            '**Enforcement at the resource.** The resource keeps the largest token it has accepted, per protected resource, and applies a write only if its token is at least that large. Two rules follow:',
            '',
            '- **Equal tokens are accepted.** They come from one grant, and a holder may write several times.',
            '- **The check and the write are one atomic step in the resource.** In a database this is a conditional update: `UPDATE ... SET value = $v, fence = $t WHERE id = $id AND fence <= $t`. Zero updated rows means the lease was lost, and the worker must stop.',
            '',
            '**Where tokens come from.** Kleppmann suggests the ZooKeeper `zxid` or znode version. Chubby hands out a **sequencer**: an opaque byte string with "the name of the lock, the mode in which it was acquired (exclusive or shared), and the lock generation number". A server receiving a request "is expected to test whether the sequencer is still valid" and to reject it if not. For servers that cannot check sequencers, Chubby offers **lock-delay**: after a holder fails, the lock server keeps others from claiming the lock for a period. The paper calls this "an imperfect but easier mechanism": it makes the race unlikely, not impossible.',
            '',
            '**Idempotency boundaries.** The fence covers only what checks it. If the paused worker also sends an email, calls a payment provider or publishes a message, nothing rejects those. They need an **idempotency key for the business operation**, such as `settlement:2026-12-11`, and not the fencing token: the new holder redoes the same operation under a new token, and the duplicate must still be recognised.',
          ].join('\n'),
          production: [
            '- **Treat every lease as advisory unless the resource checks a token.** Ask, for each resource the holder touches, "what rejects a late write here?" If the answer is "nothing", you have a lease for efficiency, not for correctness.',
            "- **Make the write conditional.** In SQL use a `fence` column and `WHERE fence <= $token`. In object stores use the store's conditional write, if it has one. For a resource that cannot check anything, route writes through a service that can.",
            '- **Handle "rejected" as "lease lost".** Stop the work, do not retry with the same token, and log the token you held and the one the resource had seen.',
            '- **Give external side effects their own idempotency key**, derived from the business operation. Fencing and idempotency answer different questions: "is this writer still current?" and "has this operation already happened?".',
            '- **Do not tune your way out.** A longer TTL delays failover after a real crash; shorter renewal intervals raise load; neither bounds a pause. Measure GC pauses and set the TTL for failover time, then rely on the fence for safety.',
          ].join('\n'),
        },
        simplifications: [
          'One lease protects one resource; sharded leases with one token per shard work the same way per shard.',
          'Consensus inside the lease service (Raft, ZooKeeper Atomic Broadcast) is assumed and not explained here.',
          "Redlock and multi-instance Redis locking are left out; Kleppmann's article discusses them.",
        ],
      },
      {
        id: 'interleaving-timeline',
        type: 'diagram',
        title: 'One interleaving: a GC pause between the check and the write',
        purpose:
          "Follow W1: every check it makes succeeds, and its write still arrives after W2's. Only the last column, the resource's own comparison, sees the writes in the order they land.",
        exhibit: {
          id: 'lease-timeline',
          kind: 'table',
          title: 'Lease TTL 10 s, renewal every 3 s; illustrative timeline, fictional system',
          columns: ['Time (s)', 'W1', 'W2', 'Lease service', 'daily_totals row (fence column)'],
          rows: [
            ['0', 'acquires lease', '', 'holder W1, token 41, expires 10', 'total 0, fence 40'],
            ['3', 'renews', '', 'expires 13', ''],
            ['4', 'computes total 1,200', '', '', ''],
            ['5', 'checks: holder W1, token 41, 5 < 13: OK; GC pause starts', '', '', ''],
            ['13', '(paused, no renewal)', '', 'lease expires', ''],
            ['14', '(paused)', 'acquires lease', 'holder W2, token 42, expires 24', ''],
            ['15', '(paused)', 'writes 1,250 with token 42', '', 'total 1,250, fence 42'],
            [
              '45',
              'resumes; writes 1,200 with token 41',
              '',
              '',
              'no fence: total 1,200 (lost update). Fenced: 41 < 42, rejected',
            ],
          ],
          caption:
            "Illustrative, constructed by hand. W1's renewal at 3 s succeeded and its check at 5 s succeeded; neither could see the 40 s pause that followed. The same shape runs in the Code Lab exercise as the scripts PAUSED and RENEWED.",
        },
        alt: 'A timeline table with columns time, W1, W2, lease service and the database row. At 0 s W1 acquires the lease with token 41, expiring at 10 s; the row has total 0 and fence 40. At 3 s W1 renews, so the lease expires at 13 s. At 4 s W1 computes a total of 1,200. At 5 s W1 checks that it holds the lease, which succeeds, and then a GC pause starts. At 13 s the lease expires while W1 is paused. At 14 s W2 acquires the lease with token 42. At 15 s W2 writes 1,250 with token 42 and the row records fence 42. At 45 s W1 resumes and writes 1,200 with token 41: without a fence the row becomes 1,200, a lost update; with the fence, 41 is lower than 42 and the write is rejected.',
      },
      {
        id: 'worked-paused-owner',
        type: 'worked-example',
        title: 'Worked example: fencing a settlement total in PostgreSQL',
        problem:
          'Two workers compete for a lease to write the daily settlement total in the row `daily_totals(day = 2026-12-11)`. Follow the interleaving in the table above and make the row reject W1\'s late write. W1 also sends a "settlement complete" email to finance after writing. What protects the row, and what protects the email?',
        assumptions: [
          'The lease service grants one holder at a time and increments the token on every grant.',
          'The row has a `fence` column holding the largest token applied so far (40 before the run).',
          'Fictional system and data; the timeline is illustrative.',
        ],
        steps: [
          {
            text: 'At 0 s W1 is granted the lease with token 41, expiring at 10 s; it renews at 3 s, moving the expiry to 13 s.',
            why: 'Renewal keeps a live holder in place. It is code that W1 runs, so it stops when W1 stops.',
            state: 'lease: holder W1, token 41, expires 13 | row: total 0, fence 40',
          },
          {
            text: 'At 5 s W1 checks the lease (holder W1, token 41, 5 < 13) and the check succeeds. Then a 40 s GC pause starts before the UPDATE is sent.',
            why: 'The check is true when it runs. Nothing in W1 can observe the pause that follows it: this is the gap between the check and the write.',
            state: 'W1 holds a stale belief: "I own the lease with token 41"',
          },
          {
            text: 'At 13 s the lease expires. At 14 s W2 is granted it with token 42 and at 15 s writes with a conditional update.',
            why: 'The resource applies the write only if its token is at least the largest it has seen, and records the new token in the same statement.',
            code: {
              language: 'sql',
              code: code`
                UPDATE daily_totals
                   SET total = 1250, fence = 42
                 WHERE day = DATE '2026-12-11'
                   AND fence <= 42;   -- 1 row updated
              `,
            },
            state: 'row: total 1,250, fence 42',
          },
          {
            text: 'At 45 s W1 resumes and sends the same statement with its own values: total 1,200 and token 41. What does PostgreSQL do, and what must W1 do next?',
            why: 'The check and the write happen in one statement inside the resource, in the order the writes arrive, so the stale token is compared with the newer one.',
            learnerCompletes: true,
            state:
              '`WHERE fence <= 41` matches no row, because fence is 42: 0 rows updated, the total stays 1,250. W1 must treat 0 rows as "lease lost", stop, and not retry with token 41.',
          },
          {
            text: 'W1 had queued the "settlement complete" email before the pause; W2 sends one too. Attach the idempotency key `settlement:2026-12-11` to the send, and have the mail service drop a key it has already seen.',
            why: 'The email service does not check fencing tokens, so the fence does not reach it. The key names the business operation, so the duplicate is caught whichever token sent it; a key built from the token (41 or 42) would let both through.',
            state: 'row protected by the fence; email protected by the operation key',
          },
        ],
        result:
          'The row ends at 1,250 with fence 42 and W1 learns it lost the lease. Renewal at 3 s and the check at 5 s both succeeded and could not have prevented the late write; the conditional update in the resource did. The email, which the fence cannot reach, is deduplicated by an idempotency key for the operation.',
        incorrectApproach: {
          approach: 'Raise the TTL to 60 s, renew every second, and re-check the lease immediately before the UPDATE.',
          whyItFails:
            'A pause has no upper bound, and renewal and the re-check run inside the paused process, before the pause. A 61 s pause after the re-check produces the same lost update. The longer TTL also delays failover by up to a minute when a worker really crashes.',
        },
      },
      {
        id: 'apply-lease-fencing',
        type: 'application',
        title: 'Application: write the grant and the storage-side check',
        item: { kind: 'exercise', id: 'exercise-py-lease-fencing' },
      },
      {
        id: 'transfer-payout-leader',
        type: 'transfer',
        title: 'Transfer: a leader that writes files and calls a payout API',
        item: { kind: 'question', id: 'distsys-consensus-010' },
        shift:
          'The protected resources are an object-store file and an external payout API that knows nothing of fencing tokens, instead of a database row.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A lease expires so a crashed holder cannot block others, but a paused holder resumes believing it still owns the lease.',
          'Renewing the lease or checking ownership before writing happens before the pause, so neither closes the gap between the check and the write.',
          'A fencing token grows with every grant; the resource accepts a write only if its token is at least the largest it has accepted, in one atomic step.',
          'Equal tokens come from one grant and are accepted; equality alone, or a holder name, cannot order two owners.',
          'Rejected means "lease lost": stop, do not retry with the same token.',
          'Side effects the resource cannot fence need an idempotency key for the business operation, not one derived from the token.',
        ],
      },
    ],
    completion: { attempt: ['apply-lease-fencing', 'transfer-payout-leader'] },
    resources: [{ kind: 'primer', id: 'distributed-systems/consensus-coordination' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '6e8285cabd5c972c',
    },
  },
])
