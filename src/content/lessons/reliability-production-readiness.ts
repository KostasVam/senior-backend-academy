import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'reliability-production-readiness',
    title: 'Production readiness reviews: blockers, accepted risks and rollback',
    objectives: [
      { concept: 'production-readiness', objective: 'prr-blockers' },
      { concept: 'production-readiness', objective: 'prr-evidence' },
    ],
    level: 3,
    prerequisites: ['requirements-and-nfrs'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['requirements-and-nfrs'],
      },
      {
        id: 'what-a-review-is',
        type: 'explanation',
        title: 'What a readiness review checks, and why',
        depths: {
          refresher: [
            '- A **production readiness review** asks whether a service can be operated before it takes real traffic or changes hands.',
            '- It checks ownership and on-call, objectives and alerts with runbooks, dashboards, capacity, dependencies and their limits, rollback, and backups that have been restored.',
            '- Each finding is classified by the failure it would cause: **blockers** must be fixed first; **accepted risks** get an owner, a date and a reason.',
            '- The rollback needs a measurable **trigger** and a person allowed to pull it.',
            '- Evidence beats statements: a test page, an alert seen firing, a timed restore, a flag flipped in production.',
          ].join('\n'),
          foundational: [
            'A service can pass every test and still be unready for production. Tests show that the code does what it should; a readiness review asks what happens when it does not, and whether anyone will notice and be able to act.',
            '',
            'The Google SRE book describes the **Production Readiness Review (PRR)** as the usual first step before an SRE team takes on a service. Reviewers learn the service, check it against a checklist built from best practice and recent incidents, and agree improvements with the developers before responsibility moves. The areas it names are system architecture and dependencies; instrumentation, metrics and monitoring; emergency response; capacity planning; change management; and performance (availability, latency and efficiency). The book’s chapter on launches adds a launch coordination checklist that asks, among others, about single points of failure, dependency failure, client behaviour such as automatic retries, manual processes and rollout planning, and it insists that each checklist question should be justified, ideally by a past failure.',
            '',
            'For a team without a dedicated SRE organisation, the same questions work as a launch review. A useful set, each with the failure it prevents:',
            '',
            '- **Ownership and on-call**: a named team is paged. Without it, an outage lasts until someone notices by chance.',
            '- **Objectives and alerts**: an SLO for what users experience, alerts on it, each linked to a **runbook**. Resource alerts alone can stay silent while every request fails.',
            '- **Dashboards**: request rate, errors and latency, to confirm impact and see recovery.',
            '- **Capacity**: the expected peak, with headroom, measured against the real system.',
            '- **Dependencies**: their limits (quotas, rate limits, timeouts) and what the service does when they fail or throttle.',
            '- **Rollback**: a tested way back, such as a flag or a previous release, with a trigger.',
            '- **Data**: backups that have been restored, with the time it took.',
            '',
            '**Common misconceptions.** "Ready means every item is green": a review ends in a decision with stated risks, not a perfect checklist. "Our load test covered capacity": only for what it exercised; mocked dependencies hide their limits. "We can roll back": only if the path has been exercised and someone knows when to use it.',
          ].join('\n'),
          production: [
            '**Classify, do not collect.** For every finding ask: if we launch with this, what fails, how badly, and how quickly can we undo it? Findings that cause or prolong user impact, and that nothing else covers, are **blockers**. Findings whose worst case is bounded, or covered by another control, are **accepted risks**. An accepted risk has three parts: an owner, a date, and the reason it is tolerable. Without them it is a forgotten risk.',
            '',
            '**The rollback is the keystone.** A fast, tested rollback is what makes many other risks acceptable, which is why detection and response findings block even when the rollback is excellent: a flag nobody flips protects nothing. Write the trigger as a measurement (for example, error ratio above an agreed threshold for five minutes, or a fast SLO burn) and give the on-call engineer the authority to act on it without approval.',
            '',
            '**Ask for evidence.** A statement ("alerts are configured") is not the same as a fact ("this alert paged the on-call in yesterday’s drill"). Reasonable evidence includes a test page, an alert seen firing in a drill, a load test against the real dependency or a confirmed quota, a restore with its duration, and the rollback flag flipped once in production at low traffic.',
            '',
            '**Keep the checklist alive.** Checklists grow after incidents. Each line should name the failure it prevents; lines that no longer prevent anything should go, or the review turns into paperwork that teams learn to game.',
          ].join('\n'),
        },
        simplifications: [
          'Security and privacy reviews, which usually run alongside, are left to the security material.',
          'The organisational side of an SRE engagement (training, gradual onboarding, handing back a service) is only mentioned.',
        ],
      },
      {
        id: 'checks-table',
        type: 'diagram',
        title: 'Checks, the failures they prevent and the evidence to ask for',
        purpose:
          'Compare the last two columns. Every check exists because of a failure, and every check has a piece of evidence that is stronger than the team saying it is done.',
        exhibit: {
          id: 'checks',
          kind: 'table',
          title: 'A readiness checklist with reasons',
          columns: ['Check', 'Failure it prevents', 'Evidence to ask for'],
          rows: [
            ['Owner on call', 'An outage that nobody is paged for', 'A test page that reached the on-call engineer'],
            ['Alerts on the SLO, with runbooks', 'Users failing while resource metrics look normal', 'An alert seen firing in a drill, with its runbook link'],
            ['Capacity for the expected peak', 'Saturation at the first busy hour', 'A load test against the real system at the forecast peak plus headroom'],
            ['Dependency limits and behaviour', 'A quota or a slow dependency turning into a cascade', 'Written quotas compared with the forecast; retry and timeout settings reviewed'],
            ['Rollback with a trigger', 'Impact that lasts while people debate', 'The flag or previous release used once in production; the trigger written down'],
            ['Restorable backups', 'Data loss after a bad change or deletion', 'A restore with its duration and a data check'],
          ],
          caption: 'A starting point, not a complete list; a team’s own incidents add lines.',
        },
        alt: 'A table of six readiness checks. An owner on call prevents outages nobody is paged for; evidence is a test page. Alerts on the SLO with runbooks prevent users failing while resource metrics look normal; evidence is an alert seen firing in a drill. Capacity for the expected peak prevents saturation; evidence is a load test against the real system. Dependency limits prevent a quota or slow dependency from becoming a cascade; evidence is written quotas compared with the forecast. Rollback with a trigger prevents prolonged impact; evidence is the rollback used once in production. Restorable backups prevent data loss; evidence is a timed restore.',
      },
      {
        id: 'worked-review',
        type: 'worked-example',
        title: 'Worked example: classifying the findings of a small review',
        problem:
          'A team will move its notification sender from a cron job to a new service. Findings: (1) alerts exist for error ratio and latency and link to a runbook; (2) the provider that sends e-mails allows 50 messages per second and the nightly digest sends 200,000 messages in a burst; (3) backups of the template database have never been restored, and templates are also kept in the repository; (4) the old cron job can be re-enabled by a configuration change that has never been tried. Classify each finding and name the rollback trigger.',
        assumptions: [
          'The digest is the busiest moment of the day.',
          'Users tolerate a digest that arrives an hour late, but not a missing one.',
        ],
        steps: [
          {
            text: 'Finding 1 passes: alerts on user-facing symptoms with runbooks exist. Ask for evidence that one has fired in a drill.',
            why: 'A check is satisfied by evidence, not by a configuration file.',
          },
          {
            text: 'Finding 2 is a blocker unless the sender paces itself: 200,000 messages at 50 per second take about 67 minutes. Without pacing, most requests are refused, and naive retries make it worse.',
            why: 'The failure is near certain at the first digest, so it is not a risk to accept but a design gap. Pacing under the quota, with backoff on refusals, turns it into a delay users tolerate.',
            learnerCompletes: true,
          },
          {
            text: 'Finding 3 is an accepted risk: the templates can be rebuilt from the repository. Record an owner and a date for a restore test.',
            why: 'The worst case is bounded by another copy, so it does not change launch risk; the restore test still has to happen.',
          },
          {
            text: 'Finding 4 is a blocker until the switch back has been tried once: re-enable the cron job in a test environment and in production with the new service paused for one run.',
            why: 'The rollback is what makes the remaining risks acceptable; an untried rollback may fail when it is needed.',
          },
          {
            text: 'Trigger: if the digest has not finished within two hours of its start, or the error ratio stays above the agreed threshold for ten minutes, the on-call engineer pauses the service and re-enables the cron job.',
            why: 'A trigger written as a measurement can be acted on at night without a meeting.',
          },
        ],
        result:
          'Two blockers (pacing under the provider quota, an untested rollback), one accepted risk with an owner and a date (restore test), one check passed pending evidence, and a measurable rollback trigger owned by the on-call engineer.',
        incorrectApproach: {
          approach: 'Mark all four findings as blockers to be safe, and launch only when every item is resolved.',
          whyItFails:
            'It treats a bounded risk the same as a certain failure, delays the launch for work that does not change launch risk, and teaches the team that the review is a hurdle rather than a decision.',
        },
      },
      {
        id: 'guided-blockers',
        type: 'guided',
        title: 'Guided practice: which findings block',
        item: { kind: 'question', id: 'sre-targets-010' },
        support:
          'For each finding, ask what fails on launch day if it stays as it is, and whether the flag covers it. Remember that the flag only helps if someone notices and the flag works.',
      },
      {
        id: 'apply-review',
        type: 'application',
        title: 'Application: chair a readiness review',
        item: { kind: 'question', id: 'sre-targets-009' },
      },
      {
        id: 'transfer-recovery-claim',
        type: 'transfer',
        title: 'Transfer: a recovery objective nobody has exercised',
        item: { kind: 'question', id: 'sre-incidents-008' },
        shift:
          'Instead of a launch, the readiness question is asked of a regional recovery plan that exists on paper, so the evidence to demand is an exercised failover rather than a launch checklist.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A readiness review asks whether a service can be operated: owner on call, SLO alerts with runbooks, dashboards, capacity, dependency limits, rollback, restorable backups.',
          'Classify each finding by the failure it would cause: blockers first; accepted risks with an owner, a date and a reason.',
          'The rollback makes other risks acceptable only if someone detects the problem and the rollback has been exercised.',
          'Write the rollback trigger as a measurement and let the on-call engineer act on it.',
          'Ask for evidence, not statements, and keep each checklist line tied to the failure it prevents.',
        ],
      },
    ],
    completion: { attempt: ['apply-review', 'transfer-recovery-claim'] },
    resources: [
      { kind: 'primer', id: 'sre/reliability-targets' },
      { kind: 'primer', id: 'sre/incident-recovery' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: '36fe423867503031',
    },
  },
])
