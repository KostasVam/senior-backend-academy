import { defineQuestions } from '@/content/define'

export default defineQuestions('leadership', 'delivery-incidents', [
  {
    id: 'leadership-delivery-001',
    tags: ['incident-response', 'postmortem', 'blameless', 'communication'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Leading a production incident and its postmortem',
    prompt:
      'Tell me about a production incident that you led. Walk me through how you ran it while it was happening, and then how you ran the postmortem. What changed as a result?',
    rubric: [
      { id: 'role-clarity', text: 'Took or assigned explicit roles (incident lead, people investigating, someone communicating) and kept leading separate from debugging', weight: 3, level: 'must' },
      { id: 'mitigate-first', text: 'Prioritised stopping the impact (rollback, feature flag, failover) over finding the root cause', weight: 3, level: 'must' },
      { id: 'communication', text: 'Communicated to stakeholders at regular intervals with facts, impact and next update time', weight: 2, level: 'must' },
      { id: 'blameless', text: 'Ran a blameless postmortem that examined how the system and process allowed the failure, not who caused it', weight: 3, level: 'must' },
      { id: 'evidence-timeline', text: 'Worked from evidence: a timeline, hypotheses tested and discarded, and an explicit record of decisions', weight: 2, level: 'senior' },
      { id: 'impact-quantified', text: 'Quantified the impact, including data and money: affected customers, wrong or missing records, and how they were corrected', weight: 2, level: 'senior' },
      { id: 'actions-followed', text: 'Produced a small number of owned, dated actions that address causes and detection, and followed them to completion', weight: 3, level: 'senior' },
      { id: 'calm-people', text: 'Managed the people: kept the channel calm, protected the person who made the triggering change, handled fatigue and handover', weight: 2, level: 'senior' },
      { id: 'systemic-learning', text: 'Drew a lesson beyond the single incident and spread it to other teams or systems with the same weakness', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Names an individual as the root cause, or "human error" as the conclusion',
      'Spent the outage searching for the root cause while a rollback was available',
      'Cannot say what the impact was or how the affected data was corrected',
      'Postmortem actions are vague ("be more careful", "improve testing") or were never completed',
      'Presents themselves as the hero who fixed it alone',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer; incidents differ, and the story may include things you did badly.\n\nA strong answer has two halves.\n\n**During the incident**\n\n- **Roles.** One person leads and does not debug. Others investigate. One person communicates. In a small team you may hold two roles, but say that you separated them deliberately.\n- **Mitigation before diagnosis.** The first question is "what stops the harm quickest?": roll back, switch off a flag, fail over, shed load. Root cause can wait until customers are safe.\n- **Rhythm.** Updates at fixed intervals, containing impact, what is known, what is being tried, and when the next update comes. An explicit decision log.\n- **Care with data.** In financial systems, stopping the bleeding may mean pausing a consumer or a posting job so that no more wrong data is written, and recording exactly what will need correction.\n\n**After the incident**\n\n- **Blameless.** People acted on the information they had. The questions are why the action seemed reasonable, why the system allowed it, and why detection took as long as it did. Blameless does not mean without accountability: actions have owners.\n- **Timeline and contributing causes,** not a single "root cause". Usually there is a trigger, a latent condition, and a gap in detection.\n- **Few, specific actions,** each with an owner and a date, tracked to completion. One for prevention, one for detection, one for faster mitigation is a good shape.\n- **Sharing.** The write-up is published, and other teams with the same weakness are told.',
    productionImplications:
      'Organisations that punish the person who triggered an incident get fewer reports and slower incidents, because people hide what they know. The practical tests of a healthy process are that the engineer who made the triggering change presents part of the postmortem, that action items are completed (track the completion rate), and that time to detect and time to mitigate are measured separately. For financial data, an incident is not closed when the service is up; it is closed when the affected records have been corrected through the normal audited path and reconciled.',
    misconceptions: [
      {
        claim: 'The goal during an incident is to find the root cause.',
        correction: 'The goal is to end the impact. Diagnosis that does not serve mitigation can wait until afterwards.',
      },
      {
        claim: 'Blameless means nobody is accountable.',
        correction: 'It means the analysis targets the conditions that made the mistake possible. Accountability lives in owned, dated corrective actions.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional payments company, I was on call when alerts fired at 14:10 on a Tuesday: the settlement consumer\'s lag was rising and merchants\' payout balances had stopped updating. A deployment had gone out at 13:55.\n\n**Task.** I was the senior engineer on call, so I declared an incident and took the lead.\n\n**Action.** I opened a channel and assigned roles in the first five minutes: two engineers to investigate, our support lead to handle merchant communication, and I said explicitly that I would coordinate and not debug. My first question was what would stop the impact. The deployment was the obvious suspect, so we rolled it back at 14:22 without waiting for an explanation. Lag kept growing, which told us the rollback was not enough: the new version had written events in a format the old one could not read. I decided to pause the consumer so that it would not skip or misapply events, and wrote that decision and its reason in the channel. I posted an update every twenty minutes: impact, what we knew, the next step, and the time of the next update. One engineer wrote a small tolerant reader, we tested it against the stuck events in staging, deployed at 15:40, and the backlog drained by 16:05. Before closing the incident I asked for a reconciliation of payout balances against the ledger. It showed 37 payouts delayed and none wrong.\n\nFor the postmortem two days later, I asked the engineer who had made the change to build the timeline with me, and I opened by saying we were there to understand the system. We found three contributing causes: a schema change released without a compatibility check, a rollback procedure that assumed data written by the new version was readable by the old, and an alert on lag that fired fifteen minutes later than it could have. We agreed three actions with owners and dates.\n\n**Result.** All three were completed within a month: a schema-compatibility check in CI, a rule that readers are deployed before writers, and a tighter lag alert. I presented the write-up at our engineering forum, and two other teams adopted the CI check. What I would do better: I paused the consumer twelve minutes later than I should have, because I hoped the rollback would be enough.',
    followUps: [
      {
        prompt: 'During the incident, a senior manager joins the channel and starts directing people to try different things. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Keeps a single line of command without embarrassing the manager',
          'Gives the manager what they need: a clear status, the current plan, the next update time',
          'Redirects their input into the process (suggestions to the incident lead) and offers them a useful role, such as external communication',
          'Is willing to hand over the lead explicitly if that is appropriate, but not to run with two leads',
        ],
        modelAnswer:
          'Two people directing is how incidents get longer, so I address it at once and politely. I would say in the channel: I am leading this incident, here is the status, here is what we are trying now, and the next update is in fifteen minutes. Then I would message the manager directly: your ideas are welcome, please send them to me so that the investigators have one queue; and it would help most if you could take the communication with the partner bank. In my experience senior people start directing because they lack information, and a crisp status solves most of it. If they really wanted to lead, I would hand over explicitly and say so in the channel. The one thing I would not accept is ambiguity about who decides.',
      },
      {
        prompt: 'The postmortem shows that the trigger was an engineer skipping a documented step under time pressure. How do you keep it blameless and still fix the problem?',
        difficulty: 'expert',
        keyPoints: [
          'Asks why skipping was possible and why it seemed reasonable: time pressure, a step that is slow or often unnecessary, no guard in the tooling',
          'Treats a manual step that can be skipped as a system weakness; automates or enforces it',
          'Looks at the pressure itself: who set the deadline, and whether skipping steps is normalised',
          'Supports the engineer in presenting their view; the write-up describes actions, not character',
          'Separates this from repeated negligence, which is a management conversation and not a postmortem topic',
        ],
        modelAnswer:
          'I would start from the assumption that a reasonable person skipped the step, and ask why that was the reasonable thing at that moment. Usually I find some combination of these: the step takes twenty minutes, it had found nothing the last fifty times, a release deadline was close, and nothing in the tooling prevented skipping it. Each of those is a property of the system. So the actions are to automate the step or make the pipeline refuse to proceed without it, and to look at why the deadline produced that pressure. In the write-up I describe what happened in neutral terms, for example "the verification step was not run", and I ask the engineer to tell the meeting what they saw and knew, because their account is the most valuable data we have. If someone repeatedly ignored safeguards, that would be a matter for their manager in private; it is a different process, and mixing the two would end honest reporting in postmortems.',
      },
    ],
    prerequisites: ['The STAR method', 'Rollback and feature flags', 'Blameless postmortems'],
    versions: [],
    references: [
      { title: 'Site Reliability Engineering (Beyer, Jones, Petoff, Murphy)', kind: 'book', locator: 'Chapter 14, Managing Incidents' },
      { title: 'Site Reliability Engineering (Beyer, Jones, Petoff, Murphy)', kind: 'book', locator: 'Chapter 15, Postmortem Culture: Learning from Failure' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-delivery-002',
    tags: ['monolith-decomposition', 'service-boundaries', 'legacy-systems', 'strangler-fig', 'leading-migrations'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Proposing the decomposition of a monolith',
    prompt:
      'You join a fictional lender whose core system is an eight-year-old monolith: one deployable, one database with 400 tables, and four teams that block each other at every release. Management asks you to propose how to break it up.\n\nHow do you decide whether and where to split it, how do you define the service boundaries, and how do you lead the migration? If you have led something comparable, tell that story.',
    rubric: [
      { id: 'goal-first', text: 'Clarifies the goal (independent delivery, scalability of one part, reliability) and questions whether microservices are the answer; considers a modular monolith', weight: 3, level: 'must' },
      { id: 'boundaries-by-domain', text: 'Derives boundaries from business capabilities and bounded contexts, using evidence such as change coupling and data ownership, not from technical layers', weight: 3, level: 'must' },
      { id: 'data-ownership', text: 'Treats the shared database as the hard part: each service owns its data, and the plan covers how tables, joins and transactions are separated', weight: 3, level: 'must' },
      { id: 'incremental', text: 'Migrates incrementally with a strangler approach, starting with a well-chosen first extraction, and keeps the system releasable throughout', weight: 3, level: 'must' },
      { id: 'consistency', text: 'Addresses what replaces in-process calls and database transactions: API contracts, events, sagas, idempotency, eventual consistency where acceptable', weight: 2, level: 'senior' },
      { id: 'people', text: 'Aligns team structure and ownership with the boundaries and brings the teams into the design', weight: 2, level: 'senior' },
      { id: 'prerequisites', text: 'Checks operational prerequisites: deployment automation, observability, on-call; and builds them before multiplying services', weight: 2, level: 'senior' },
      { id: 'proposal', text: 'Presents a written proposal with options, costs, risks, milestones and measurable success criteria, and secures a decision', weight: 2, level: 'senior' },
      { id: 'stop-criteria', text: 'Defines what will not be split and when to stop, and keeps delivering business value during the migration', weight: 2, level: 'staff' },
      { id: 'money-paths', text: 'Protects financial correctness across the split: reconciliation between old and new paths, no dual writes without a plan', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Starts by choosing technologies or by drawing one service per table or per entity',
      'Proposes a rewrite from scratch with a big-bang switch',
      'Splits the code and keeps all services on the shared database indefinitely',
      'Does not mention the cost: operational complexity, distributed transactions, slower local development',
      'Leaves the existing teams out of the boundary decisions',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer. "Do not split, modularise" can be a strong recommendation if it is reasoned.\n\n**Start with why.** The stated pain is that four teams block each other. That is a problem of *independent delivery*. It can be addressed by services, but also by clear modules inside one deployable with enforced boundaries, which is cheaper to operate. The proposal should compare both and say what the goal demands.\n\n**Find the boundaries.** Good boundaries follow the business: origination, servicing, payments, collections, reporting. Evidence to use:\n\n- Which files and tables change together (version-control history), and which teams touch them.\n- Which tables are written by which part of the code. Writers define ownership.\n- Where the language changes: "account" in servicing and in the general ledger are different concepts.\n\nA boundary is good when most changes stay inside it and when it can own its data.\n\n**The database is the migration.** Splitting code while sharing 400 tables yields a distributed monolith. For each extraction: identify the tables the capability owns, cut the joins and foreign keys that cross the boundary, replace them with API calls or replicated read models, and decide what happens to transactions that used to span both sides.\n\n**Migrate by strangling.** Put a routing layer in front, extract one capability, run old and new in parallel where money is involved and compare, switch traffic gradually, remove the old code. Choose the first extraction to be valuable but not the most entangled: it has to prove the path and build the platform.\n\n**Lead it.** A written proposal with options and costs, boundaries drawn in workshops with the teams, team ownership aligned to the boundaries, milestones that each deliver something, and success criteria such as lead time and release independence.',
    productionImplications:
      'Decompositions fail more often for operational and organisational reasons than for design reasons: no deployment pipeline per service, no tracing across calls, unclear on-call, and a migration that stalls at 60 percent, leaving two systems to maintain. Commit to finishing each extraction, including deleting the old code and tables, before starting the next. For financial flows, every step that moves a write path needs a parallel run with reconciliation and an idempotent switch, because a dual write without a single source of truth produces exactly the inconsistencies the ledger exists to prevent. Measure the outcome you wanted (deployment frequency per team, releases blocked by another team) and report it, or the programme loses its sponsor.',
    misconceptions: [
      {
        claim: 'Microservices are the natural next stage for any large monolith.',
        correction: 'They trade one set of problems for another. If the goal is team autonomy, a well-modularised monolith may reach it at lower cost; services are justified where independent deployment or scaling is really needed.',
      },
      {
        claim: 'Service boundaries can be read from the data model: one service per main table.',
        correction: 'Entity services are chatty and coupled. Boundaries follow business capabilities and transactional needs, and several tables usually belong to one service.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional lender, the core system was an eight-year-old monolith with one database of about 400 tables. Four teams shared it, releases happened every three weeks, and about a third were delayed by another team\'s change. I joined as a senior engineer and was asked to propose a decomposition.\n\n**Task.** I understood the task as finding the cheapest change that would let the teams deliver independently, and I said so, because "microservices" was already being used as the name of the goal.\n\n**Action.** I spent the first three weeks on evidence. I analysed two years of commit history for files and tables that change together, mapped which code wrote to which tables, and ran two workshops with the teams and with people from operations and finance to name the business capabilities. Five clusters emerged, and they matched how the business talked: origination, servicing, payments, collections, reporting. The change-coupling data showed that payments was both the most contended area and the cleanest to separate: it wrote to 31 tables, and only six had joins from elsewhere.\n\nI wrote a proposal with three options: stay and modularise, extract everything, or a hybrid. I recommended the hybrid: enforce module boundaries inside the monolith for all five areas, and extract only payments as a service first, because it had its own scaling and release needs. I listed prerequisites honestly: we had no per-service pipeline and no distributed tracing, so the first milestone was platform work. For the extraction itself we used a strangler approach. We put an interface in front of the payments module, moved the 31 tables to their own schema, replaced the six joins with API calls and one replicated read model, and ran old and new paths in parallel for a month, with a daily reconciliation of every payment. Then we shifted traffic by product, ten percent at a time. Payments got its own team ownership and on-call.\n\n**Result.** The extraction took seven months, two more than I had proposed, mostly because of the cross-boundary joins. Afterwards the payments team released on its own cadence, several times a week, and blocked releases across all teams fell from about a third to under a tenth, much of that from the module boundaries alone. We decided not to extract reporting at all. My main lesson: I should have costed the database separation table by table before giving a date.',
    followUps: [
      {
        prompt: 'An operation in the monolith updates a loan and posts a payment in one database transaction. After the split these belong to two services. How do you handle it?',
        difficulty: 'advanced',
        keyPoints: [
          'First question whether the boundary is right if the two must be strictly atomic',
          'If the split stands: one service owns each state; coordinate with a saga, using an outbox for reliable events and idempotent handlers',
          'Define the intermediate states and the compensation (for example a reversal posting) explicitly, with the business',
          'Avoid two-phase commit across services and avoid dual writes from one service into both stores',
          'Reconcile the two sides continuously',
        ],
        modelAnswer:
          'My first reaction is to question the boundary: if the business truly needs those two changes to be atomic, they may belong together. Assuming the split is right, I give each state one owner and coordinate. The payment service records the payment and, in the same local transaction, writes an event to its outbox. The loan service consumes the event idempotently and updates the loan. For the time in between there is a visible state, payment received and loan update pending, and I agree with the business what customers see during it. If the loan update is rejected, the compensation is a reversal posting, not a delete. I would not use a distributed transaction between the services, and I would not let one service write into both databases. And I would add a reconciliation that compares payments with loan updates, because that is how I would find a lost event.',
      },
      {
        prompt: 'Nine months in, two of five planned extractions are done, the business is impatient, and the remaining ones look harder. Do you continue?',
        difficulty: 'expert',
        keyPoints: [
          'Returns to the original goal and measures whether it has been reached, instead of following the plan for its own sake',
          'Evaluates each remaining extraction on its own cost and benefit; stopping is a legitimate outcome',
          'Makes sure what is done is finished: old code and tables removed, ownership clear, no half-migrated state',
          'Presents the options and the data to the sponsor and gets an explicit decision',
          'Avoids sunk-cost reasoning in both directions',
        ],
        modelAnswer:
          'I would go back to why we started. If the goal was independent delivery and the numbers show the teams are now mostly unblocked, the remaining extractions have to justify themselves one by one, and "it was in the plan" is not a justification. For each I would estimate the cost again with what we have learned and state the benefit in terms of the original goal. I would expect to recommend continuing with one, where contention is still high, and stopping the others at a clean module boundary inside the monolith. Before stopping anything I would make sure the two finished extractions are really finished: the old code deleted, the old tables dropped, on-call and ownership clear. A half-migrated system is the worst end state. Then I would present this to the sponsor as a decision with data, and say plainly that changing the plan on evidence is the programme working.',
      },
    ],
    prerequisites: ['Bounded contexts', 'Strangler Fig pattern', 'Sagas and the transactional outbox', 'The STAR method'],
    versions: [],
    references: [
      { title: 'Monolith to Microservices (Sam Newman)', kind: 'book', locator: 'Chapter 3, Splitting the Monolith; Chapter 4, Decomposing the Database' },
      { title: 'Martin Fowler: Strangler Fig Application', url: 'https://martinfowler.com/bliki/StranglerFigApplication.html', kind: 'article' },
      { title: 'Martin Fowler: Monolith First', url: 'https://martinfowler.com/bliki/MonolithFirst.html', kind: 'article' },
    ],
    estimatedSeconds: 660,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-delivery-003',
    tags: ['technical-debt', 'prioritization', 'delivery-pressure', 'measuring-impact'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Balancing technical debt against feature delivery',
    prompt:
      'Tell me about a time you had to balance paying down technical debt against delivering features under pressure. How did you decide what to fix and what to leave, how did you get agreement, and how did you know whether it was worth it?',
    rubric: [
      { id: 'debt-as-cost', text: 'Describes the debt by its concrete cost (incidents, lead time, defects, onboarding time), not as code they disliked', weight: 3, level: 'must' },
      { id: 'prioritised', text: 'Prioritised: chose specific items by cost and by where upcoming work would touch them, and consciously left others', weight: 3, level: 'must' },
      { id: 'business-language', text: 'Made the case to non-engineers in terms of delivery, risk or money, and reached an explicit agreement', weight: 3, level: 'must' },
      { id: 'kept-delivering', text: 'Kept delivering features while paying debt down incrementally, instead of asking for a freeze', weight: 2, level: 'senior' },
      { id: 'measured', text: 'Measured the effect with before-and-after data and reported it', weight: 3, level: 'senior' },
      { id: 'safety', text: 'Reduced the risk of the refactoring itself: tests first, small steps, feature flags, parallel runs for critical paths', weight: 2, level: 'senior' },
      { id: 'deliberate-debt', text: 'Shows that taking on debt can be a sound decision when it is deliberate, recorded and has a repayment trigger', weight: 2, level: 'staff' },
      { id: 'sustainable', text: 'Established a lasting mechanism: a visible debt register, a capacity agreement, or debt work attached to features', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Asks for a feature freeze or a rewrite as the only solution',
      'Justifies the work with "clean code" or "best practice" alone',
      'Refactored without telling stakeholders, or hid the work inside estimates',
      'Has no evidence that the work made a difference',
      'Treats all debt as bad and all shortcuts as someone else\'s fault',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer.\n\nThe metaphor is useful when taken literally: debt has **interest**, the extra effort every change costs because of it, and **principal**, the effort to remove it. Debt in code that nobody touches charges no interest and can be left. Debt in the path of next quarter\'s roadmap charges it on every feature.\n\nA strong answer shows:\n\n- **Quantified interest.** "Each new fee type takes three weeks instead of one because of this module, and it caused four of our last six incidents."\n- **Selection.** A short list ranked by interest and by proximity to planned work. Saying what you chose *not* to fix is a sign of judgement.\n- **A negotiated arrangement.** Common forms: a fixed share of capacity, debt work attached to the feature that passes through the area, or a time-boxed investment with a stated return. Whatever the form, it was agreed openly with product.\n- **Safe execution.** Characterisation tests before changing legacy code, small reversible steps, and for calculation paths a parallel run with comparison of results.\n- **Evidence afterwards.** Lead time, incident count or defect rate before and after, reported to the people who gave the capacity.\n\nMature answers also acknowledge the other direction: a shortcut taken deliberately to hit a date, written down with the condition under which it will be repaid, is prudent debt.',
    productionImplications:
      'Debt becomes dangerous when it is invisible to the people who set priorities. A debt register with an estimated cost per item, reviewed at planning, turns a recurring argument into a routine decision. In calculation engines, be wary of "refactoring" that changes results in the last decimal: any restructuring of a money path needs a golden-master comparison over real data before and after. Track one or two delivery metrics continuously (lead time for a typical change, incidents by component), because they both justify the investment and show when it has stopped paying.',
    misconceptions: [
      {
        claim: 'Technical debt is the result of bad engineering and should be eliminated.',
        correction: 'Some debt is a deliberate and sensible trade for speed. The problem is unrecorded debt with no repayment plan in code that changes often.',
      },
      {
        claim: 'Business stakeholders do not care about technical debt.',
        correction: 'They care about slower delivery, incidents and risk. Debt described in those terms, with numbers, gets prioritised like any other investment.',
      },
    ],
    modelAnswer:
      '**Situation.** At a company (fictional), my team owned the fee calculation module of a payments platform. It had grown by copy and paste: eleven fee types, each a variation of the same 600 lines. The roadmap for the next two quarters contained five more fee types, and the last one had taken three weeks and caused an incident.\n\n**Task.** As tech lead I had to keep the roadmap moving and stop each new fee type from costing more than the previous one.\n\n**Action.** I began with numbers. From the tracker and the incident log: the last four fee types averaged 14 working days each, and four of our six incidents in the past year were in that module. I listed nine debt items and ranked them by how much they slowed the planned work. Only three were in the path of the roadmap: the duplicated calculation logic, the absence of tests around rounding, and a hand-edited configuration file. I proposed to my product manager that we fix those three and leave the other six, and I named the six. The offer was specific: the next fee type would take five weeks instead of three because we would restructure as part of it, and I expected each one after that to take about one week. She agreed, with a checkpoint after the first one. We wrote golden-master tests first, capturing the results of 20,000 real fee calculations, then extracted the common logic in small steps behind a flag, and ran the old and new paths side by side for two weeks, comparing every result.\n\n**Result.** The restructured fee type took five and a half weeks. The next four averaged six working days, and the module had one incident in the following year. I showed the before-and-after chart at the quarterly review, which made the next such conversation much easier. Three of the six items we left alone are still there, and that is fine: nobody has needed to touch that code. I also learned to write down the shortcuts we take on purpose: we now keep a short debt register with a trigger for each item.',
    followUps: [
      {
        prompt: 'Describe a time you deliberately chose to take on technical debt. How did you make sure it was repaid?',
        difficulty: 'advanced',
        keyPoints: [
          'A real deadline or learning goal that justified the shortcut',
          'The shortcut was contained (behind an interface, in one place) and did not compromise correctness or security',
          'It was recorded with its cost and a trigger or date for repayment, and stakeholders knew',
          'Reports whether it was actually repaid',
        ],
        modelAnswer:
          'For a partner launch with a fixed date, we hard-coded the partner\'s fee schedule in a class instead of extending our configuration model, which saved about two weeks. I was comfortable with it because it was contained behind the same interface as the other schedules, it was fully tested, and it did not touch the calculation itself. I wrote it into our debt register with the cost, which was that every change to that partner\'s fees needed a deployment, and a trigger: we repay when a second partner needs custom fees, or after six months, whichever comes first. I told the product manager at the time, so it was a joint decision. The second partner arrived after four months and we did the configuration work as part of that project. If the trigger had never fired, leaving it would also have been the right outcome.',
      },
      {
        prompt: 'Product leadership says there is no capacity for debt work for the next two quarters. What do you do?',
        difficulty: 'expert',
        keyPoints: [
          'Seeks to understand the business pressure behind the statement and accepts that it may be the right call',
          'Makes the cost visible in delivery terms: what the roadmap will cost in time and risk with and without the investment',
          'Finds the smallest high-return items and attaches them to features that pass through the same code',
          'Protects non-negotiable hygiene (tests on money paths, security patches) as part of normal work, not as debt projects',
          'Agrees a review point and tracks the indicators, so that the decision can be revisited on evidence',
        ],
        modelAnswer:
          'First I would want to know what is behind it: a funding round, a regulatory date, a competitor. It may well be the right call, and my job is to make sure it is made with the costs in view. So I would show what the planned roadmap costs with the current code: these five features pass through that module, at the current rate that is fourteen weeks, and it has caused these incidents. Then I would not ask for a debt project. I would propose that the features that pass through the worst area include the restructuring they need, with honest estimates, and I would pick the one or two items with the best return. Some things I do not put up for negotiation, because they are part of doing the work properly: tests on calculation paths and security updates. And I would ask for a review in one quarter, with two indicators we both watch, lead time and incidents. If they get worse, we have the evidence to revisit the decision; if not, leadership was right.',
      },
    ],
    prerequisites: ['The STAR method', 'Characterisation and golden-master tests'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Technical Debt', url: 'https://martinfowler.com/bliki/TechnicalDebt.html', kind: 'article' },
      { title: 'Martin Fowler: Technical Debt Quadrant', url: 'https://martinfowler.com/bliki/TechnicalDebtQuadrant.html', kind: 'article' },
      { title: 'Working Effectively with Legacy Code (Michael Feathers)', kind: 'book', locator: 'Chapter 13, I Need to Make a Change, but I Don\'t Know What Tests to Write (characterization tests)' },
    ],
    estimatedSeconds: 420,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-delivery-004',
    tags: ['leading-migrations', 'dual-write', 'backfill', 'reconciliation', 'zero-downtime'],
    difficulty: 'foundational',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Moving customer records to a new store without downtime',
    prompt:
      'You lead the migration of customer records from an old database to a new service-owned store. The application must stay available throughout, no record may be lost, and each step must be reversible until the old store is gone.\n\nPut the migration steps in order.',
    items: [
      { id: 'dual-write', text: 'Change the application to write every change to both stores, with the old store remaining the source of truth.' },
      { id: 'backfill', text: 'Copy existing records from the old store into the new one, skipping any record that dual writes have already brought up to date.' },
      { id: 'reconcile', text: 'Compare the two stores record by record and fix the causes of discrepancies until the comparison stays clean for an agreed period.' },
      { id: 'switch-reads', text: 'Serve reads from the new store, behind a flag that can switch reads back to the old one.' },
      { id: 'stop-old-writes', text: 'Make the new store the source of truth, replicating its changes back to the old store for a safety period.' },
      { id: 'decommission', text: 'Archive the old store\'s data and decommission it.' },
    ],
    order: ['dual-write', 'backfill', 'reconcile', 'switch-reads', 'stop-old-writes', 'decommission'],
    explanation:
      'Each step makes the next one safe, and each is reversible until the last.\n\n1. **Dual write first.** From this point every new change reaches both stores. If the backfill ran first, changes made while it was running would be missing from the new store. The old store stays authoritative, so turning dual writes off is a safe rollback.\n2. **Backfill.** Copies everything that existed before dual writes started. It must not overwrite a record that dual writes have already updated, typically by comparing a version or update timestamp, and it should be idempotent so it can be rerun.\n3. **Reconcile.** Proves the two stores agree before anyone depends on the new one. Discrepancies point at bugs in the dual-write path or the mapping; fix the cause, not just the record.\n4. **Switch reads behind a flag.** Users now see data from the new store, while writes still go to both, so switching back loses nothing.\n5. **Stop writing to the old store.** Replicating changes back keeps the old store current, so switching back stays possible until it is decommissioned. Do it only after reads have been stable for the agreed period.\n6. **Decommission.** Archive according to retention requirements, then remove.\n\nThe leadership part is as important as the order: agree the success criteria and rollback triggers for each step with the owning teams in advance, and announce each transition.',
    productionImplications:
      'Dual writes have a classic failure mode: the write to one store succeeds and the other fails, so the stores diverge. Either write to the new store asynchronously from a change stream or outbox of the old one, or log and repair failed secondary writes, and rely on reconciliation to prove it works. Make the reconciliation a dashboard rather than a one-off script, so drift after the switch is also visible. Keep each step separately deployable and keep the rollback for each step rehearsed; most migration incidents happen when two steps are combined to save time.',
    misconceptions: [
      {
        claim: 'Backfill the historical data first, then turn on dual writes.',
        correction:
          'Changes made during the backfill would then be missing. Turn on dual writes first, or capture changes from the start of the backfill and replay them.',
      },
      {
        claim: 'Once the stores reconcile, reads and writes can be switched together.',
        correction:
          'Switching reads while writes still go to both keeps a cheap rollback. Switching both at once removes it at the moment of highest risk.',
      },
    ],
    modelAnswer:
      'Dual writes first, with the old store still authoritative, so nothing written during the migration is lost. Then the backfill, skipping records the dual writes already updated. Then reconciliation until the stores stay in agreement for an agreed period. Then I switch reads behind a flag, which I can flip back because writes still go to both. Only when reads have been stable do I make the new store authoritative, replicating its changes back to the old one for a safety period so that switching back stays possible, and the decommission comes last after archiving. As the lead I would also agree rollback triggers and success criteria for each step with the teams up front.',
    followUps: [
      {
        prompt: 'During reconciliation, about 0.1% of records differ, always in the same field. What do you do before moving on?',
        difficulty: 'intermediate',
        keyPoints: [
          'Do not proceed; a consistent pattern points to a bug in the dual-write path or the mapping',
          'Find and fix the cause, then repair the affected records with an idempotent job',
          'Restart the clean-period clock after the fix',
          'Communicate the delay with the reason, rather than switching on schedule',
        ],
      },
    ],
    prerequisites: ['Expand-and-contract changes', 'Idempotent jobs'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Strangler Fig Application', url: 'https://martinfowler.com/bliki/StranglerFigApplication.html', kind: 'article' },
      { title: 'Martin Fowler and Pramod Sadalage: Evolutionary Database Design', url: 'https://martinfowler.com/articles/evodb.html', kind: 'article' },
      { title: 'Microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'leadership-delivery-005',
    tags: ['legacy-systems', 'risk-management', 'characterization-tests', 'incremental-change'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'Changing a legacy system that nobody understands',
    prompt:
      'Tell me about a time you had to make an important change to a legacy system that had few tests, little documentation and nobody left who fully understood it. How did you approach it, how did you manage the risk, and what was the result?',
    rubric: [
      { id: 'understand-first', text: 'Invested in understanding before changing: reading code, production logs and data, finding former owners or users', weight: 3, level: 'must' },
      { id: 'safety-net', text: 'Built a safety net around the area being changed: characterization tests, golden-file comparisons, or shadow runs against production traffic', weight: 3, level: 'must' },
      { id: 'small-steps', text: 'Changed in small, reversible steps with a rollback plan, rather than a large rewrite', weight: 2, level: 'must' },
      { id: 'risk-communication', text: 'Communicated the risk and the plan to stakeholders, including what could go wrong and how it would be detected', weight: 2, level: 'senior' },
      { id: 'observability', text: 'Added monitoring or logging to see the effect of the change in production', weight: 2, level: 'senior' },
      { id: 'respect', text: 'Treated the legacy code and its authors with respect, recognising that it encodes real business rules', weight: 1, level: 'senior' },
      { id: 'leave-better', text: 'Left the system more understandable for the next person: tests, documentation, a map of the area', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Proposes a full rewrite as the first step',
      'Changed the code directly in production without a safety net',
      'Dismisses the legacy code as garbage written by incompetent people',
      'Has no way of knowing whether the change broke something',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer.\n\nLegacy systems usually encode business rules that are documented nowhere else, often including rules nobody remembers asking for. The risk is not that the change is hard to write, but that it silently breaks one of those rules.\n\nA strong approach:\n\n1. **Understand the area.** Read the code paths you will touch, look at production data and logs to see which branches actually run, and find people who know the system: former developers, operators, long-standing users.\n2. **Build a safety net around the change, not the whole system.** Characterization tests that record current behaviour, or a golden-file comparison over a sample of real inputs, or a shadow run that executes old and new code side by side and compares outputs.\n3. **Change in small, reversible steps.** Separate refactoring from behaviour change, use feature flags, deploy in stages.\n4. **Make the risk visible.** Tell stakeholders what could break, how you will detect it and how fast you can roll back.\n5. **Leave it better.** The tests and notes you created are the first documentation the system has had in years.',
    productionImplications:
      'Changes to legacy systems fail most often through unknown dependencies: a batch job that reads a column you renamed, a downstream report that relies on a sort order, a customer integration on an old format. Look at access logs and database statistics to find readers before changing a contract, and keep the old behaviour behind a flag until production traffic has confirmed the new one. A shadow comparison on real traffic finds more than any test suite written from documentation that does not exist.',
    misconceptions: [
      {
        claim: 'The safest way to deal with a legacy system is to rewrite it.',
        correction:
          'A rewrite has to rediscover every undocumented rule, usually through production incidents. Incremental change with a safety net is far less risky in most cases.',
      },
      {
        claim: 'Characterization tests must cover the whole system before any change is made.',
        correction: 'They need to cover the behaviour around the change. Building coverage where you work keeps the effort proportional.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional utility company, I had to change how a fifteen-year-old billing module calculated late-payment charges, because a regulation capped them. The module was a single 4,000-line class with no tests, and its author had left years before.\n\n**Task.** I was the senior engineer responsible for the change, with a regulatory deadline eight weeks away.\n\n**Action.** I spent the first week understanding it. I traced the calculation with a debugger on real inputs, and found a retired operations analyst who explained two odd branches: legacy tariffs for customers on old contracts. Then I built a safety net: I extracted three months of production billing inputs, ran them through the existing code, and saved the outputs as golden files, which gave me roughly 200,000 test cases for the exact area I was changing. I refactored first, with no behaviour change, until the outputs matched exactly. Then I added the cap as a separate, flagged rule. Before switching it on, I ran old and new side by side for one billing cycle and compared every bill; only capped charges differed, and by the expected amounts. I sent the comparison to the finance lead and the compliance officer before release.\n\n**Result.** We switched it on two weeks before the deadline, with no billing complaints related to the change. The golden-file harness stayed in the build, and the next two changes to the module took days instead of weeks. I also wrote a short page explaining the legacy tariffs, which had been tribal knowledge.',
    followUps: [
      {
        prompt: 'Your characterization tests reveal that the legacy system has been calculating something incorrectly for years. What do you do?',
        difficulty: 'intermediate',
        keyPoints: [
          'Keeps the current behaviour in the refactoring and treats the fix as a separate decision',
          'Assesses impact: how many customers, how much money, since when',
          'Informs the business owner and, where relevant, compliance, who decide on correction and communication',
          'Fixes it in a separate, visible change, with a plan for affected customers',
        ],
        modelAnswer:
          'I would not quietly fix it inside the refactoring, because that mixes two changes and hides a business decision. I would first size the impact: how many customers, how much money, since when, using the same production data. Then I would take it to the business owner, and to compliance if customers were overcharged, because correcting past bills and telling customers is their decision. The fix itself goes in as a separate, flagged change with its own tests, and ideally with a remediation job for past bills if that is what the business decides.',
      },
      {
        prompt: 'Management asks whether the legacy module should be rewritten. How do you answer?',
        difficulty: 'advanced',
        keyPoints: [
          'Frames the answer around business needs: rate of change, risk, cost of operating the current system',
          'Compares a rewrite with incremental replacement (strangler fig) and with continued investment in the existing code',
          'Names the hidden cost of rewrites: rediscovering undocumented rules, running two systems',
          'Recommends a staged approach with measurable checkpoints',
        ],
        modelAnswer:
          'I would answer with what the business needs from the module. If it changes twice a year, the harness we built makes it cheap enough to keep. If it must change monthly or blocks a new product, replacement is worth considering, but not as a big-bang rewrite. A rewrite has to rediscover every undocumented rule, like those legacy tariffs, usually through incidents. I would propose strangling it: route one tariff family at a time to new code, compare outputs with the old module using the same golden-file approach, and stop at any point if the value is not there. That gives management checkpoints and a way out.',
      },
    ],
    prerequisites: ['The STAR method', 'Characterization tests'],
    versions: [],
    references: [
      { title: 'Working Effectively with Legacy Code (Michael Feathers)', kind: 'book', locator: 'Chapter 13, I Need to Make a Change, but I Don\'t Know What Tests to Write' },
      { title: 'Martin Fowler: Strangler Fig Application', url: 'https://martinfowler.com/bliki/StranglerFigApplication.html', kind: 'article' },
    ],
    estimatedSeconds: 360,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation', 'rubric'],
      limitations:
        'Strangler approach and the cost of rewrites checked against Fowler; characterization tests against Feathers chapter 13 (title confirmed from a listing, book not read). The legacy-billing story and numbers are fictional and are guidance, not fact.',
      fingerprint: '6acff535e4322530',
    },
  },
  {
    id: 'leadership-delivery-006',
    tags: ['delivery-pressure', 'project-recovery', 'scope-management', 'communication'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Recovering a project that is slipping halfway through',
    prompt:
      'Tell me about a time a project you led was clearly going to miss its date, and you found out halfway through rather than at the end. How did you assess the situation, what options did you consider, how did you communicate it, and what happened?',
    rubric: [
      { id: 'honest-assessment', text: 'Re-estimated the remaining work honestly, based on actual progress rather than the original plan', weight: 3, level: 'must' },
      { id: 'early-communication', text: 'Told stakeholders as soon as the slip was clear, with facts and options, instead of hoping to catch up', weight: 3, level: 'must' },
      { id: 'options', text: 'Considered several levers: reducing or splitting scope, moving the date, changing approach, adding people, and their real costs', weight: 3, level: 'must' },
      { id: 'brooks', text: 'Recognised that adding people late often slows a project down, and used it only where work could be separated cleanly', weight: 2, level: 'senior' },
      { id: 'root-cause', text: 'Understood why the plan was wrong (unknowns, dependencies, interruptions) and addressed the cause, not only the date', weight: 2, level: 'senior' },
      { id: 'team-health', text: 'Protected the team from unsustainable overtime as the main recovery strategy', weight: 2, level: 'senior' },
      { id: 'lessons', text: 'Changed how future projects are planned or tracked so slips become visible earlier', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Kept the slip hidden, hoping the team would catch up',
      'Relied on sustained overtime as the plan',
      'Added several new engineers late without considering onboarding cost',
      'Blames the team or the stakeholders for the slip',
      'Quietly cut testing or quality to hit the date',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer.\n\nEvery experienced lead has run a late project. The question tests whether you see the problem early, tell people the truth, and choose levers that actually work.\n\n**Assess.** Re-estimate the remaining work from observed velocity and what you now know, not from the original plan. Identify why the plan was wrong: an underestimated unknown, a late dependency, unplanned interruptions.\n\n**Options and their real costs.**\n\n- **Scope:** usually the most effective lever. Which parts are needed by the date and which can follow? Splitting the release often preserves the business goal.\n- **Date:** sometimes the honest answer; the cost depends on why the date exists.\n- **Approach:** a simpler technical solution, buying a component, dropping a nice-to-have integration.\n- **People:** Brooks\'s law observes that adding people to a late software project makes it later, because of onboarding and coordination. It can help for well-separated work given to people who already know the codebase.\n- **Overtime:** a short burst can be acceptable; as a plan it reduces quality and morale and often makes things later.\n- **Quality:** cutting testing is a hidden decision to take risk on behalf of others, and must not be made silently.\n\n**Communicate early,** in writing, with the new forecast, the cause, the options and a recommendation. Stakeholders can adapt to bad news at the halfway point; they cannot adapt to bad news on the day.',
    productionImplications:
      'Projects slip gradually and are reported late because each week the gap seems recoverable. Tracking forecast completion dates over time, rather than percent complete, makes a slip visible early: if the forecast moves by a week every week, the plan is wrong. Cutting testing or rollout safeguards to recover a date shifts risk into production, where it shows up as incidents attributed to "bad luck". Any such trade-off should be explicit and accepted by the person who owns the risk.',
    misconceptions: [
      {
        claim: 'Adding engineers is the natural way to recover a late project.',
        correction:
          'New people need onboarding and increase coordination, which can delay the project further. It helps only when work can be split cleanly and given to people already familiar with the code.',
      },
      {
        claim: 'It is better to report a slip once you are sure, to avoid alarming stakeholders.',
        correction: 'Stakeholders have the most options when they hear early. A forecast with a range is better than certainty delivered too late to act on.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional travel company I led a team of six building a new refunds flow, due in twelve weeks for a contractual date with a partner. At week six we had finished about a third of the work, not half.\n\n**Task.** As lead, the forecast and the communication were mine.\n\n**Action.** I re-estimated with the team from our actual pace, and the honest forecast was week sixteen. The cause was clear: the integration with the partner\'s refund API was much harder than planned because their sandbox did not match production. Before telling anyone, I prepared options. Option one: keep the full scope and deliver at week sixteen. Option two: hit week twelve with refunds for single-booking trips, about 85 percent of volume, and multi-leg trips at week fifteen. Option three: add two engineers from another team, which I advised against because they would need weeks to learn the domain. I also proposed asking the partner for a production-like test environment, which was the real root cause. I sent this to the product director the same week and recommended option two. She agreed, and negotiated with the partner, who accepted the split since it covered most of their customers. The partner also gave us a test environment, which cut integration time.\n\n**Result.** We shipped single-booking refunds in week twelve and multi-leg refunds in week fourteen, a week earlier than forecast, without weekend work. Since then I track a forecast completion date every week rather than percent complete, and I flag any project whose forecast moves two weeks in a row.',
    followUps: [
      {
        prompt: 'Your director insists on the full scope by the original date and suggests the team works weekends. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Explains the expected effect of sustained overtime on quality and pace with concrete reasoning',
          'Restates the options and asks which constraint is really fixed, and why',
          'Can accept a short, voluntary, bounded effort with recovery time, but not as the plan',
          'Makes explicit any quality or risk trade-off that the plan implies and who accepts it',
        ],
        modelAnswer:
          'I would take it seriously, because it probably reflects a real commitment. I would ask what exactly is fixed: the date, the scope, or a specific customer outcome, since that usually opens options. Then I would be honest about weekends: for a short, bounded push, with people opting in and getting time back, it can work. As the plan for six weeks it would mean tired people making mistakes in a refunds system, and I would expect more defects and a slower second half. If the director still requires the full scope on the date, I would ask which risks we are accepting, for example less testing on multi-leg refunds, and make sure that decision is written down with its owner, rather than letting the team absorb it silently.',
      },
      {
        prompt: 'Looking back, what in the original plan should have warned you, and what do you change in how you plan now?',
        difficulty: 'expert',
        keyPoints: [
          'Identifies the specific unknown that was treated as known, such as an external integration',
          'Retires the biggest uncertainty first: a spike against the real integration in week one',
          'Plans with ranges and explicit assumptions, revisited at fixed points',
          'Tracks forecast dates over time to detect slippage trends early',
        ],
        modelAnswer:
          'The warning sign was that the riskiest part, an external integration we had never used, was scheduled in the middle of the plan and estimated like internal work. I treated an unknown as known. Now I do two things differently. I schedule the biggest uncertainty first, so in week one we build a thin end-to-end call against the real partner environment, even if it is ugly. And I estimate with ranges and write the assumptions down, for example that the sandbox matches production, then check them at fixed points. Combined with a weekly forecast date, that turns a surprise at week six into a conversation at week two.',
      },
    ],
    prerequisites: ['The STAR method', 'Estimation with ranges'],
    versions: [],
    references: [
      { title: 'The Mythical Man-Month (Frederick P. Brooks)', kind: 'book', locator: 'Chapter 2, The Mythical Man-Month' },
      { title: 'The Staff Engineer\'s Path (Tanya Reilly)', kind: 'book', locator: 'Chapter 6, Why Have We Stopped?' },
    ],
    estimatedSeconds: 420,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation', 'rubric'],
      limitations:
        'Brooks\'s law (training and communication overhead) confirmed via secondary sources; The Mythical Man-Month and Reilly chapter 6 were not read, and Brooks\'s chapter number comes from a listing. Re-estimation, overtime and scope advice is judgement.',
      fingerprint: 'fc0544a56f7d7b32',
    },
  },
])
