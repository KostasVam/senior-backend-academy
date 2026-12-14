import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'distributed-multi-region-trade-offs',
    title: 'Multi-region: recovery targets, write ownership, failover and failback',
    objectives: [
      {
        concept: 'multi-region-trade-offs',
        objective: 'mr-options',
      },
      {
        concept: 'multi-region-trade-offs',
        objective: 'mr-ownership',
      },
      {
        concept: 'multi-region-trade-offs',
        objective: 'mr-failover',
      },
    ],
    level: 3,
    prerequisites: ['replication', 'database-backup-recovery'],
    minutes: 45,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['replication', 'database-backup-recovery'],
      },
      {
        id: 'regions-explained',
        type: 'explanation',
        title: 'From recovery targets to a topology',
        depths: {
          refresher:
            '- Start from **targets**: RTO (how long a regional outage may last) and RPO (how much recent data may be lost), weighed against cost.\n- The options, cheapest first: **one region with backups restorable elsewhere**, **active-passive** with a warm standby, **active-active** with a **home region per key**.\n- **Asynchronous replication** loses the writes not yet copied when a region fails: RPO is the lag at that moment. **Synchronous** gives RPO zero and adds a cross-region round trip to every write.\n- Data with invariants needs **one writer at a time**. Two writable regions with last-writer-wins silently discard one of two conflicting writes.\n- Failover: decide deliberately, **fence the old region first**, then promote. Failback: **rebuild the old region as a replica**, reconcile what never replicated, move back in a planned window.\n- A plan that is not drilled does not work when needed.',
          foundational:
            'Running in more than one region protects against a whole region becoming unavailable. It does not protect against a bad deployment, corrupted data or a failing dependency, which spread to every region unless releases and backups are designed for them too. And it is expensive: a second environment, cross-region traffic, and operations that are harder to reason about. So the question is never "should we be multi-region?" but "what outage must we survive, how fast, and with how much loss?"\n\n**Targets.** The recovery time objective (RTO) is how long the service may be unavailable after a regional failure. The recovery point objective (RPO) is how much recently written data may be lost. They come from the cost of downtime and of lost data, and they decide the topology:\n\n- **Backups restorable in another region:** RTO of hours (rebuild the environment, restore the data), RPO of minutes with continuous archiving. Cheapest.\n- **Active-passive (warm standby):** a scaled-down copy runs in the second region with an asynchronous replica. RTO of minutes to an hour, RPO of seconds.\n- **Active-active with a home region per key:** both regions serve traffic; each customer, clinic or account is owned by one region, which takes its writes. RTO for a region\'s keys is the time to move their ownership; RPO is still the replication lag unless replication is synchronous.\n\n**One writer at a time.** Stateless services are easy to run in two places; data with invariants is not. If two regions both accept writes for the same record, any two writes within the replication delay conflict. Last-writer-wins keeps one and silently drops the other, which is acceptable for a profile picture and not for a booking, a stock level or a licence count. A home region per key keeps every invariant a local check in one region and turns "active-active" into two active-passive systems facing opposite directions.\n\n**Replication and loss.** With asynchronous replication a write is confirmed before it reaches the other region, so a regional failure loses the writes in flight: at 150 writes a second and 2 seconds of lag, about 300. Synchronous replication confirms only after the other region has the write, which makes RPO zero and adds at least one cross-region round trip to every write. When the other region is unreachable, a synchronous system must either stop writing or fall back to asynchronous, and the RPO is no longer zero.\n\n**Failover.** The decision to move a region\'s ownership is rarely made by a health check alone, because a brief network problem that looks like an outage would cause a failover and a second writer. A person following a runbook, or automation that waits long enough and checks from several places, decides. The old region is then **fenced** so it cannot accept writes even if it comes back: routing removed, credentials revoked, its primary stopped. Only then is the other region promoted for those keys.\n\n**Failback** is the riskier half. The returning region holds writes that never replicated, and the other region has since accepted new ones. The returning region is rebuilt as a replica of the current owner; its unreplicated writes are extracted, compared with what happened since, and reconciled by the business rules. Ownership moves back in a planned window with the same fencing steps.\n\n**Drills.** Regional failover is rare, so it fails on what nobody exercised: credentials valid only in the failed region, DNS records with long lifetimes, configuration that drifted, capacity that is not there. Moving real traffic to the other region and back on a schedule, with the time measured, is the only proof.',
        },
        simplifications: [
          'Specific cloud services, global databases with built-in consensus, and conflict-free replicated data types are left out.',
          'The figures in the worked example are illustrative, not measured.',
        ],
      },
      {
        id: 'options-table',
        type: 'diagram',
        title: 'Three options against the same targets',
        purpose:
          'Notice that RPO is not zero in any option with asynchronous replication, including active-active, and that cost rises much faster than the improvement in RTO.',
        exhibit: {
          id: 'region-options',
          kind: 'table',
          title: 'Options for surviving a regional failure (illustrative)',
          columns: ['Option', 'Typical RTO', 'RPO with asynchronous replication', 'Writers per key', 'Relative cost'],
          rows: [
            ['Backups restorable in another region', 'hours', 'minutes (archiving interval)', 'one', 'low'],
            ['Active-passive, warm standby', 'minutes to an hour', 'seconds (replication lag)', 'one', 'medium'],
            [
              'Active-active, home region per key',
              "minutes for the failed region's keys",
              'seconds (replication lag)',
              'one per key',
              'high',
            ],
          ],
          caption:
            'Illustrative ranges; the real figures depend on data size, automation and how often the plan is exercised.',
        },
        alt: "A table comparing three options. Backups restorable in another region: RTO of hours, RPO of minutes, one writer, low cost. Active-passive with a warm standby: RTO of minutes to an hour, RPO of seconds, one writer, medium cost. Active-active with a home region per key: RTO of minutes for the failed region's keys, RPO of seconds, one writer per key, high cost.",
      },
      {
        id: 'worked-targets',
        type: 'worked-example',
        title: 'Worked example: targets, a choice and a failback for appointment booking',
        problem:
          'Larchmere Clinics books appointments for 300 clinics: about 150 bookings a second at the evening peak. Replication to a second region is asynchronous with a lag of about 2 seconds, up to 30 seconds during bursts. The business accepts being down for up to an hour in a regional outage and losing at most a minute of bookings. Two regions must never accept bookings for the same slot; after a regional failure, bookings lost in replication are recovered and any clash is resolved with the patient. Choose the topology, compute what a failure can lose, budget the recovery time, and plan the failback.',
        assumptions: [
          'The second region has a warm standby that can be scaled to full capacity in about ten minutes.',
          'Cross-region round trip is about 30 ms.',
          'DNS records for the service have a 60-second lifetime.',
        ],
        steps: [
          {
            text: 'Compare the targets with the options. An RTO of an hour and an RPO of a minute are met by active-passive with asynchronous replication; active-active would add cost and conflict handling without being required.',
            why: 'The cheapest option that meets the targets is the default. More topology is more to operate and more to get wrong.',
          },
          {
            text: 'Compute the loss. At 150 bookings a second, 2 seconds of lag loses about 300 bookings; 30 seconds during a burst loses about 4,500. Both are within a minute of data, so the RPO is met.',
            why: 'RPO with asynchronous replication is the lag at the moment of failure, so the worst case uses the worst lag, not the average. Lost bookings also make their slots look free in the promoted region, so they can be booked again; failback finds and resolves these clashes.',
            learnerCompletes: true,
          },
          {
            text: 'Budget the recovery time: about 5 minutes to confirm the outage and decide, 2 minutes to fence the failed region (routing removed, credentials revoked), 1 minute to promote the replica, 10 minutes to scale the standby, and up to 1 minute for DNS to follow. About 20 minutes in total, within the hour.',
            why: 'Each step is a place where the plan can be slow or fail; budgeting them shows where automation pays off.',
          },
          {
            text: "Plan the failback. When the failed region returns, rebuild it as a replica of the new primary. Extract the bookings it wrote after its last replicated position, compare each with the slot's current state, keep those that do not conflict and contact patients whose slot was taken meanwhile. Move back in a quiet window with the same fencing steps.",
            why: 'Restarting the old region as a primary would create a second writer and lose the bookings made since the failover.',
          },
          {
            text: 'Reject synchronous replication for now: it would add at least 30 ms to every booking and would stop bookings or lose the guarantee whenever the regions cannot reach each other, to save at most a minute of data the business already accepts losing.',
            why: 'A stronger guarantee than the target is a cost without a benefit.',
          },
        ],
        result:
          'Active-passive with a warm standby meets an RTO of about 20 minutes and an RPO equal to the replication lag at failure, about 30 seconds in observed bursts, with an alert when lag approaches the one-minute target. There is one writer at all times. The failback is planned and reconciled. Twice a year a drill moves the service to the second region and back, and measures each step.',
        incorrectApproach: {
          approach:
            "Make both regions writable with asynchronous replication in both directions, so neither region's outage loses data and both serve local traffic.",
          whyItFails:
            'Writes confirmed in a failed region but not yet replicated are still lost, so the RPO is unchanged. Worse, the two regions can book the same slot within the replication delay in normal operation, not only after a rare regional failure, and resolving each conflict means cancelling a confirmed booking. It is more expensive, harder to operate, and breaks the rule that two regions never accept the same slot.',
        },
      },
      {
        id: 'recall-lww',
        type: 'recall',
        title: 'Check: two writable regions',
        item: {
          kind: 'question',
          id: 'distsys-scaling-008',
        },
      },
      {
        id: 'apply-request',
        type: 'application',
        title: 'Application: responding to a request for active-active',
        item: {
          kind: 'question',
          id: 'sysdesign-scaling-008',
        },
      },
      {
        id: 'transfer-elending',
        type: 'transfer',
        title: 'Transfer: failover and failback with a licence limit',
        item: {
          kind: 'question',
          id: 'distsys-scaling-009',
        },
        shift:
          'Each library has a home region already, and the invariant is a count across many loans, so loans lost in replication make the surviving region undercount and risk lending beyond the licences.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Start from RTO and RPO and the cost of an outage, then pick the cheapest topology that meets them.',
          'Asynchronous replication loses the writes in flight; RPO is the lag at the moment of failure.',
          'Data with invariants needs one writer at a time; active-active works by giving each key a home region.',
          'Fence the old region before promoting the new one.',
          'Fail back by rebuilding the old region as a replica and reconciling what never replicated.',
          'An unexercised failover plan does not work when needed: drill it and measure it.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-lww', 'apply-request', 'transfer-elending'],
    },
    resources: [
      {
        kind: 'lesson',
        id: 'databases-failover-and-promotion',
      },
      {
        kind: 'incident',
        id: 'incident-stale-reads-after-failover',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '4e4543cf37bc7f25',
      limitations:
        'Part 7A. An independent model recomputed the worked example (300 and 4,500 bookings, about 20 minutes), checked it against the AWS DR whitepaper (fetched) and DDIA ch. 5 (knowledge), and re-checked the fixes. Figures are illustrative. No human review.',
    },
  },
])
