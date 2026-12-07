import { defineQuestions } from '@/content/define'

export default defineQuestions('leadership', 'ownership-decisions', [
  {
    id: 'leadership-ownership-001',
    tags: ['technical-ownership', 'financial-engine', 'correctness', 'star-method'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Owning a financial calculation engine end to end',
    prompt:
      'Tell me about a system you owned end to end where correctness was critical, for example an engine that calculates interest, fees or balances. What did ownership mean in practice, beyond writing the code? Give a concrete example of something you did because you were the owner and nobody had asked you to.',
    rubric: [
      { id: 'scope-of-ownership', text: 'Defines ownership as an outcome (correct figures for customers and finance) and not as a codebase or a list of tickets', weight: 3, level: 'must' },
      { id: 'concrete-example', text: 'Gives a specific, verifiable example with their own actions in the first person, not a description of what the team generally did', weight: 3, level: 'must' },
      { id: 'correctness-practices', text: 'Shows how correctness was made demonstrable: reconciliation, golden-master or property tests, reproducible calculations, rule versioning', weight: 3, level: 'must' },
      { id: 'unprompted-action', text: 'Describes an action taken on their own initiative that prevented or shortened a problem, and how they noticed the need', weight: 2, level: 'senior' },
      { id: 'stakeholders', text: 'Worked with finance, product, compliance or operations as partners, and translated between domain rules and code', weight: 2, level: 'senior' },
      { id: 'operations', text: 'Covers the operational side: monitoring of business outcomes, runbooks, on-call, handling of corrections', weight: 2, level: 'senior' },
      { id: 'measured-result', text: 'States a measurable result and what they would do differently', weight: 2, level: 'senior' },
      { id: 'sustainability', text: 'Made the ownership survivable without them: documentation, shared knowledge, a second owner, decision records', weight: 2, level: 'staff' },
      { id: 'boundaries', text: 'Knew the limits of their authority: which decisions were theirs and which (materiality, customer communication) they escalated', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Speaks only of "we" and cannot say what they personally decided or did',
      'Equates ownership with being the only person who understands the system',
      'Has no way of knowing the engine was correct other than the absence of complaints',
      'Blames requirements, QA or another team for defects in the system they say they owned',
    ],
    explanation:
      'The rubric describes signals an interviewer listens for, not a single correct answer: your own story will differ, and that is expected.\n\nThe question tests whether you understand ownership as **responsibility for an outcome**. For a financial engine the outcome is that every figure is right, can be explained, and can be reproduced later. Code is one of several means.\n\nStrong answers usually have three layers.\n\n- **Proof of correctness.** How did you *know* the numbers were right? Typical elements are an independent reconciliation against another source, golden-master tests built from cases that finance has signed off, property tests for invariants (allocations sum to the total, accruals are additive over periods), and versioned rules so that any historical figure can be recomputed.\n- **Operational care.** Alerts on business signals (the number of accounts accrued today, the total compared with yesterday), not only on technical ones; a runbook for reruns and corrections; knowing what happens on the last day of February.\n- **Initiative with judgement.** One thing you did unasked, why you saw it, and what it prevented. And the mirror image: a decision you recognised was not yours, such as whether a one-cent difference is refunded, and took to the people who own it.\n\nUse the STAR structure and spend most of the time on your actions. Finish with a number and a lesson.',
    productionImplications:
      'Teams hire for this question because the failure modes of weak ownership in financial systems are expensive and slow to surface: a rounding change that nobody reconciled, a rule that exists only in one person\'s head, a correction made directly in the database. An owner makes the system\'s correctness observable daily, keeps the calculation reproducible, and ensures that someone else can take the pager. In an interview, the specific artefacts you mention (the reconciliation job, the rule-version column, the runbook) are what make the story credible.',
    misconceptions: [
      {
        claim: 'Ownership means doing everything yourself.',
        correction: 'It means being accountable for the outcome. Good owners delegate, document and build redundancy so that the system does not depend on them.',
      },
      {
        claim: 'A behavioural answer should show that nothing went wrong.',
        correction: 'Interviewers trust stories that include a problem, how it was detected and what changed afterwards. A flawless story sounds unexamined.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional lender, I was the lead engineer for the service that accrues daily interest on about 600,000 loan accounts and feeds the general ledger. I inherited it after a reorganisation; it worked, but correctness was assumed, not shown.\n\n**Task.** My manager\'s brief was to keep it running and deliver a new product type. I decided the real task was wider: I had to be able to prove on any morning that last night\'s figures were right.\n\n**Action.** Three things, and nobody had asked for the first. I built a daily reconciliation that recomputed a sample of 5,000 accounts with an independent implementation and compared the total posted with the total the ledger received, and it alerted me and a finance analyst on any difference. Second, I sat with two people from finance to turn their spreadsheet examples into forty golden-master cases, including leap days and back-valued payments, and those ran on every build. Third, I added the rule version and input hash to every posting, so any historical figure could be recomputed. I also wrote the rerun runbook and rotated a second engineer through on-call until she could run a correction without me.\n\n**Result.** Four months later the reconciliation caught a difference of 31 EUR across 212 accounts on the first night after a rate-table change, before statements went out. We fixed it the same day and posted adjustments. Whether to notify those customers was not my decision, so I took the exact figures to finance and compliance. Looking back, I would have built the reconciliation before the new product, not in parallel; I was lucky with the order in which things broke.',
    followUps: [
      {
        prompt: 'How did you make sure the engine did not depend on you personally?',
        difficulty: 'advanced',
        keyPoints: [
          'Names concrete mechanisms: a second on-call owner, runbooks tested by someone else, decision records, pairing on corrections',
          'Shows it was verified, for example by being absent during a rerun or a release',
          'Mentions domain knowledge transfer with finance, not only code documentation',
        ],
        modelAnswer:
          'I treated my own absence as a test. I wrote the runbooks, but the check was that a colleague executed a rerun in staging using only the runbook while I stayed silent, and we fixed every place where she had to ask. I rotated a second engineer into on-call for the engine and into the monthly meeting with finance, because the domain rules were the part that lived in my head. Design decisions went into short decision records next to the code. The real proof came when I was on leave during a quarter-end: a back-valued correction was needed, and she ran it and reconciled it without calling me.',
      },
      {
        prompt: 'Describe a time when being the owner meant saying no, or stopping a release.',
        difficulty: 'expert',
        keyPoints: [
          'A specific situation with a real cost of stopping',
          'The evidence used to justify the decision, and how it was communicated to stakeholders',
          'An alternative offered, not only a refusal',
          'What happened afterwards, including any damage to the relationship and how it was repaired',
        ],
        modelAnswer:
          'Two days before a quarter-end release, the shadow run of a new fee calculation differed from the current one on about 0.3 percent of accounts, and we could not yet explain a third of those differences. Product wanted to go ahead because the dates had been announced. I said no to switching the calculation, and I was specific about why: unexplained differences in a posting engine mean we cannot say whether customers are overcharged. What I offered was to release everything else on time, keep the new fee logic in shadow mode for one more cycle, and give a daily count of unexplained cases. It took four days to find a day-count mismatch in one product. The product manager was unhappy that week; I went through the evidence with her afterwards, and the shadow-run report later became a standard release gate that she asked for herself.',
      },
    ],
    prerequisites: ['The STAR method', 'Reconciliation and reproducible calculations'],
    versions: [],
    references: [
      { title: 'The Staff Engineer\'s Path (Tanya Reilly)', kind: 'book', locator: 'Chapter 5, Leading Big Projects' },
      { title: 'Staff Engineer: Leadership beyond the management track (Will Larson)', kind: 'book', locator: 'Operating at Staff: Manage technical quality' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-ownership-002',
    tags: ['build-vs-buy', 'decision-making', 'total-cost', 'risk-assessment'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Build versus buy for a reconciliation capability',
    prompt:
      'Your company, a fictional payments provider, needs automated reconciliation between its ledger and eleven bank and processor statement feeds. Today two analysts do it in spreadsheets. A vendor offers a reconciliation product; two of your engineers are keen to build one, and estimate three months. The head of finance wants a recommendation from you in two weeks.\n\nHow do you reach a recommendation, and how do you present it? If you have made a comparable decision, describe it.',
    rubric: [
      { id: 'requirements-first', text: 'Starts from the problem and its requirements (volumes, matching rules, audit, deadlines), not from either solution', weight: 3, level: 'must' },
      { id: 'core-vs-context', text: 'Asks whether the capability differentiates the business or is supporting, and lets that weigh on the decision', weight: 2, level: 'must' },
      { id: 'total-cost', text: 'Compares total cost of ownership over several years: build effort with realistic estimates, maintenance, on-call, and for the vendor licence, integration, configuration and exit', weight: 3, level: 'must' },
      { id: 'risk', text: 'Assesses risks on both sides: vendor lock-in, data residency and security review, roadmap dependence; key-person risk, opportunity cost and underestimated scope for a build', weight: 2, level: 'senior' },
      { id: 'evidence', text: 'Reduces uncertainty with evidence inside the two weeks: a proof of concept on the hardest feed, reference calls, a spike', weight: 2, level: 'senior' },
      { id: 'involve', text: 'Involves the people affected: the analysts, finance, security, procurement, and the engineers who want to build', weight: 2, level: 'senior' },
      { id: 'recommendation', text: 'Presents a clear recommendation with options, assumptions and the conditions under which it would change, in writing', weight: 3, level: 'senior' },
      { id: 'reversibility', text: 'Considers reversibility and hybrids: buy with an anti-corruption layer, build only the differentiating part, a contract with exit terms', weight: 2, level: 'staff' },
      { id: 'team-motivation', text: 'Handles the engineers\' wish to build honestly, and addresses what the decision means for them', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Decides from preference ("we are engineers, we build" or "never build what you can buy") before looking at requirements',
      'Compares the licence price with the initial build estimate only, ignoring maintenance and integration',
      'Takes the three-month estimate at face value',
      'Presents a list of pros and cons with no recommendation',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer. Either build or buy can be the right outcome here; what is assessed is the reasoning and how the decision is communicated.\n\nA sound process has five parts.\n\n**Understand the need.** Volumes per feed, file formats, matching rules (one to one, many to one, tolerances), who works the exceptions, audit requirements, and what "done" means for finance. Spreadsheets operated by two analysts encode rules nobody has written down, so the analysts are the first interview.\n\n**Core or context.** Reconciliation is essential but rarely what customers choose a payments provider for. Supporting capabilities lean toward buying, unless the requirements are unusual enough that a product would have to be bent out of shape.\n\n**Total cost over three to five years.** For the build: the estimate corrected for what it leaves out (eleven feed adapters, an exception workflow UI, audit trail, access control, operations), then maintenance and on-call, and the cost of what those engineers will not build meanwhile. For the vendor: licence, integration effort, configuration of matching rules, security and procurement lead time, and the cost of leaving.\n\n**Evidence.** Two weeks is enough for a proof of concept with the vendor on the ugliest feed, two reference calls, and a spike that tests the engineers\' riskiest assumption.\n\n**Recommendation.** One page: the recommendation, the two or three options considered, the assumptions, the risks with mitigations, and what would change the answer. A decision record keeps it honest later.',
    productionImplications:
      'The decision is lived with for years, so the operational facts matter more than the feature list: who is paged when a feed format changes on a bank holiday, how quickly a new matching rule can be deployed, whether financial data leaves your environment, and whether you can export all matches and audit history if you leave the vendor. For a build, the long tail is the cost: bank formats change, and each of eleven adapters is a small product. Whatever is chosen, put an interface of your own between the ledger and the reconciliation component so that the choice stays reversible.',
    misconceptions: [
      {
        claim: 'Building is cheaper because the engineers are already paid for.',
        correction: 'Their time has an opportunity cost, and the build has to be maintained and operated for as long as it lives. The initial build is usually the smaller part of the cost.',
      },
      {
        claim: 'Buying removes the engineering work.',
        correction: 'Integration, data mapping, rule configuration, security review and operating the integration remain, and are often underestimated as badly as a build.',
      },
    ],
    modelAnswer:
      '**Situation.** At a payments provider (fictional), reconciliation of eleven bank feeds was done by two analysts in spreadsheets, and month-end close was slipping. A vendor had pitched to finance, two of my engineers wanted to build, and I was asked for a recommendation in two weeks.\n\n**Task.** I owned the recommendation, not the final decision, which belonged to the head of finance and my director. My job was to make it a decision on evidence.\n\n**Action.** In the first three days I sat with the analysts and wrote down the matching rules they applied; there were about thirty, and six were many-to-one matches the engineers\' estimate had not included. I asked the engineers to spike the hardest feed for three days, and asked the vendor to run the same feed in a trial. I asked security and procurement early how long onboarding would take, because that was the vendor\'s hidden lead time. Then I put both options into a three-year cost table: the build came to roughly nine months once the exception UI, audit trail and eleven adapters were counted, plus about a third of an engineer per year afterwards; the vendor was a licence plus about six weeks of integration. I wrote one page recommending that we buy, behind an interface of our own, with an exit clause for our data. I said what would change my mind: a failed trial on the many-to-one rules, or a refusal on data residency.\n\n**Result.** Finance agreed. We were live on eight feeds in ten weeks and month-end close went from six days to three. I talked to the two engineers before the decision was announced, showed them the numbers, and one of them led the integration. One thing I got wrong: I underestimated rule configuration, which took twice the vendor\'s figure, and I now ask reference customers for that number specifically.',
    followUps: [
      {
        prompt: 'What would have made you recommend building?',
        difficulty: 'advanced',
        keyPoints: [
          'The capability being a differentiator, or requirements that no product meets without heavy customisation',
          'Constraints a vendor cannot satisfy: data residency, latency, integration with a proprietary ledger model',
          'A total cost comparison that favours the build with realistic estimates, and a team able to own it long term',
          'Strategic risk: the vendor\'s viability or pricing power',
        ],
        modelAnswer:
          'A few things. If the vendor trial had failed on our many-to-one settlement rules, so that we would be writing custom code around the product anyway, the advantage disappears. If compliance had refused to let ledger data leave our environment and there was no on-premises offering. Or if reconciliation were part of what we sell, for example if we offered it to our merchants, because then owning the roadmap matters. And I would look at the vendor itself: a small supplier with one large customer is a risk I would price in. In each of those cases I would still try to narrow the build to the part that is specific to us.',
      },
      {
        prompt: 'A year later the vendor triples its price at renewal. What did you do at decision time that helps now, and what do you do next?',
        difficulty: 'expert',
        keyPoints: [
          'Decision-time safeguards: an interface between ledger and vendor, data export and exit terms in the contract, a decision record with the assumptions',
          'Now: quantify the switching cost with real data from a year of operation, and reopen the options (renegotiate, another vendor, build the narrowed core)',
          'Negotiate from a credible alternative, with procurement and finance leading the commercial side',
          'Avoid a sunk-cost or a revenge decision; rerun the same comparison with updated numbers',
        ],
        modelAnswer:
          'At decision time I had done three things for exactly this case. Our services talk to an interface of our own, not to the vendor\'s API, so replacing the component touches one adapter. The contract gives us a full export of matches and audit history. And the decision record lists the assumptions, including price. So now I would rerun the comparison with a year of real data: we know our volumes, our rules and what the integration cost. I would get a quote from a second vendor and a realistic estimate for building the core matching ourselves, which is much better understood than a year ago. Then procurement negotiates with a credible alternative in hand. I would resist both reflexes, staying because we already invested and leaving because we are annoyed; the question is the same as before, with new numbers.',
      },
    ],
    prerequisites: ['Total cost of ownership', 'Architecture decision records', 'The STAR method'],
    versions: [],
    references: [
      { title: 'Michael Nygard: Documenting Architecture Decisions', url: 'https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions', kind: 'article' },
      { title: 'Domain-Driven Design (Eric Evans)', kind: 'book', locator: 'Chapter 15, Distillation: Core Domain and Generic Subdomains' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-ownership-003',
    tags: ['estimation', 'ambiguity', 'uncertainty', 'communication'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Estimating a project when the requirements are unclear',
    prompt:
      'Tell me about a time you had to give an estimate for a significant piece of work while important things were still unknown. How did you arrive at the estimate, how did you communicate it, and what happened?',
    rubric: [
      { id: 'named-unknowns', text: 'Identifies the specific unknowns that dominated the uncertainty, instead of adding a general buffer', weight: 3, level: 'must' },
      { id: 'range', text: 'Gives a range or confidence level with stated assumptions, not a single date', weight: 3, level: 'must' },
      { id: 'reduce-uncertainty', text: 'Takes deliberate steps to reduce uncertainty early: a spike, a prototype of the riskiest part, questions to the people who know', weight: 3, level: 'must' },
      { id: 'decomposition', text: 'Decomposes the work and uses evidence such as comparable past projects or measured throughput', weight: 2, level: 'senior' },
      { id: 'estimate-vs-commitment', text: 'Distinguishes an estimate from a target and from a commitment, and negotiates scope or sequence instead of the number', weight: 2, level: 'senior' },
      { id: 'updates', text: 'Re-estimates at defined checkpoints and communicates changes early, with options', weight: 2, level: 'senior' },
      { id: 'outcome', text: 'Reports the actual outcome against the estimate honestly and what was learned', weight: 2, level: 'senior' },
      { id: 'stakeholder-needs', text: 'Understands what the estimate is needed for (a contract, a hiring plan, a launch date) and adapts precision to that decision', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Refuses to estimate until everything is specified',
      'Gives a single number and silently pads it',
      'Accepts a date imposed from outside as if it were an estimate',
      'Reports a miss only at the deadline',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer. Stories where the estimate was missed can score as well as stories where it was met, if the handling was sound.\n\nThe core ideas an interviewer hopes to hear:\n\n- **An estimate is a range with assumptions.** Early in a project the honest range is wide. Presenting "eight to fourteen weeks, most likely ten, assuming the partner API is available in sandbox by week two" is more useful than "ten weeks", because it shows what to watch.\n- **Uncertainty has sources, and sources can be attacked.** List the unknowns, rank them by how much they move the estimate, and spend the first days on the top one or two: a spike on the unfamiliar integration, a sample of the real data, a conversation with the team you depend on.\n- **Estimate, target and commitment are three things.** The business may have a target date. The estimate says how likely the target is. A commitment is a decision made knowing both. When they conflict, the levers are scope, sequence and people, not the estimate.\n- **Re-estimate on a schedule.** The range should narrow as unknowns are resolved. If it does not, that is itself news to report.\n\nA good closing reflects on calibration: how the actual compared, and what you changed in how you estimate.',
    productionImplications:
      'Estimates drive decisions with real cost: contracts signed, people hired, launches announced. The damage usually comes from false precision and late news, not from the miss itself. Keeping a simple record of estimates against actuals gives a team its own calibration, which is worth more than any technique. For work that touches financial data, add explicit time for reconciliation, migration rehearsal and sign-off; these are the items most often left out, and they are not compressible at the end.',
    misconceptions: [
      {
        claim: 'A good engineer can give an accurate single-point estimate.',
        correction: 'Accuracy early in a project is limited by what is unknown, whoever estimates. Skill shows in exposing the range, the assumptions and the plan for narrowing them.',
      },
      {
        claim: 'Adding a 30% buffer handles uncertainty.',
        correction: 'A uniform buffer hides where the risk is and is the first thing to be negotiated away. Name the risks and attach the contingency to them.',
      },
    ],
    modelAnswer:
      '**Situation.** At a lender (fictional), sales was negotiating with a partner bank that wanted our loan servicing behind their brand. I was asked on a Monday how long the integration would take, for a contract meeting on Friday. The partner\'s API documentation was a draft, and nobody knew whether their settlement files would fit our reconciliation.\n\n**Task.** I had to give a number the commercial team could use in a contract discussion, without pretending to know what I did not.\n\n**Action.** I first asked what the estimate was for: they needed to know whether a go-live in the next quarter could be promised. I broke the work into six parts and found that two carried nearly all the uncertainty: the partner\'s authentication and data model, and the settlement file format. I spent two days on those. I got sandbox credentials and made one end-to-end call, and I asked the partner for three real settlement files and ran them through our parser. That turned one unknown into a known two-week task and exposed that the other was worse than assumed. On Friday I presented ten to sixteen weeks, most likely twelve, with three written assumptions, the main one being a stable partner API by week three. I said plainly that the end of the quarter was possible only without the reporting module, and offered that as a scope option. I proposed checkpoints at weeks three and six where I would re-estimate.\n\n**Result.** The contract was signed with a two-phase scope. At week three the API was not stable; I reported a two-week slip that day, with the option of mocking it to keep other work moving, which we took. We went live in week thirteen, and reporting followed five weeks later. Since then I keep a list of my estimates against actuals; it showed me that I consistently underestimate work that depends on another company, so I now widen that part of the range on purpose.',
    followUps: [
      {
        prompt: 'The stakeholder replies: "I do not want a range, I need a date." What do you say?',
        difficulty: 'advanced',
        keyPoints: [
          'Find out which decision the date supports and how costly a miss is in each direction',
          'Offer a date with an explicit confidence level, and the earlier date that is possible with reduced scope',
          'Make the assumptions and checkpoints part of the commitment',
          'Do not convert the optimistic end of the range into a promise under pressure',
        ],
        modelAnswer:
          'I would first ask what the date will be used for, because that tells me how sure it has to be. If it goes into a contract with penalties, I give the date I am about ninety percent confident in, which is near the top of my range, and I say that it is a commitment with conditions: the assumptions I listed. If they need something earlier, I show what scope fits into the earlier date. What I will not do is hand over the optimistic end as a promise. I would also agree checkpoints, so that if an assumption breaks they hear it from me in week three and not in week twelve.',
      },
      {
        prompt: 'How do you estimate work in an area where neither you nor the team has any experience?',
        difficulty: 'expert',
        keyPoints: [
          'Say explicitly that the range is very wide and why; estimate the discovery first, as a time-boxed step with a deliverable',
          'Borrow experience: people in the organisation or outside who have done it, comparable projects',
          'Build a thin end-to-end slice to expose integration risk before estimating the rest',
          'Commit incrementally: fund the next phase on the evidence of the previous one',
          'Track how the range narrows; if it does not, escalate that as a risk',
        ],
        modelAnswer:
          'I say first that I cannot give a useful estimate of the whole yet, and I give what I can: an estimate for finding out. For example, two weeks time-boxed to build a thin slice through the riskiest path and to talk to two teams who have done something similar. At the end of that I owe a range for the rest and a list of what is still unknown. I ask for the decision to be staged in the same way, so we commit to the next phase and not to the whole project on day one. And I watch the range: after each phase it should get narrower. If it stays as wide as before, the honest message is that we still do not understand the problem, and that deserves attention more than any date.',
      },
    ],
    prerequisites: ['Work breakdown', 'The STAR method'],
    versions: [],
    references: [
      { title: 'Software Estimation: Demystifying the Black Art (Steve McConnell)', kind: 'book', locator: 'Chapter 1, What Is an "Estimate"?; Chapter 4, Where Does Estimation Error Come From?' },
      { title: 'The Mythical Man-Month (Frederick P. Brooks)', kind: 'book', locator: 'Chapter 2, The Mythical Man-Month' },
    ],
    estimatedSeconds: 420,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-ownership-004',
    tags: ['technical-debt', 'prioritization', 'payback', 'measuring-impact'],
    difficulty: 'foundational',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Payback period of fixing a flaky build pipeline',
    prompt:
      'You want to make the case for fixing a flaky CI pipeline. Over the last month, the 12 engineers on your team each lost on average **40 minutes per week** to re-running failed builds and investigating failures that turned out to be noise. The fix, including rollout, is estimated at **120 engineer-hours**. You expect it to remove **75%** of the lost time.\n\nCounting only engineering time, after how many weeks does the fix pay back its cost?',
    unit: 'weeks',
    expected: 20,
    fullWithinPct: 5,
    partialWithinFactor: 1.5,
    explanation:
      '**Worked calculation**\n\n1. Time lost today: 12 engineers × 40 minutes = 480 minutes = **8 hours per week**.\n2. Time recovered by the fix: 75% × 8 = **6 hours per week**.\n3. Payback: 120 hours ÷ 6 hours per week = **20 weeks**.\n\nThe common mistake is to divide by the full 8 hours (15 weeks), forgetting that the fix removes only part of the waste.\n\n**Why a senior engineer does this arithmetic**\n\nA payback period turns "the build is annoying" into a statement a product manager can weigh against features: about five months, after which the team gains six hours a week indefinitely. It also makes the assumptions explicit, so they can be challenged and checked.\n\n**What the number leaves out**, which should be said alongside it:\n\n- context switching: a failed build interrupts flow, and the cost of resuming is not in the 40 minutes;\n- risk: engineers who learn to re-run red builds will eventually re-run a real failure into production;\n- the measurement itself: 40 minutes is a one-month average and may be biased.\n\nPresent the core figure conservatively and list these as upside, rather than inflating the headline.',
    productionImplications:
      'Toil arguments win priority when they are quantified, measured before and after, and stated with their assumptions. Collect the baseline from data where possible (re-run counts and durations from the CI system) rather than a survey alone, and re-measure after the fix to report the real payback. A flaky pipeline also has a safety cost that engineering hours do not capture: it trains people to ignore red builds, which is how a genuine failure gets merged. Track flaky-test rate as an ongoing metric, so the problem does not quietly return.',
    misconceptions: [
      {
        claim: 'Technical work cannot be justified in business terms, so it has to be done quietly or negotiated as a favour.',
        correction:
          'Much of it can be expressed as time, risk or incidents avoided. A conservative calculation with stated assumptions is usually more persuasive than an appeal to quality.',
      },
      {
        claim: 'The payback calculation should use the total time lost.',
        correction: 'It should use the time the fix actually recovers. Assuming the fix removes all of the waste overstates the benefit.',
      },
    ],
    modelAnswer:
      'Twelve engineers losing forty minutes a week is eight hours a week. If the fix removes seventy-five percent of that, we get back six hours a week, so a hundred and twenty hours pays back in twenty weeks, roughly five months. I would present that figure as the conservative case and say what it leaves out: the cost of interruptions beyond the forty minutes, and the risk that people learn to re-run red builds until a real failure gets through. I would also take the baseline from CI data rather than only a survey, and measure again after the fix to report what we actually got.',
    followUps: [
      {
        prompt: 'Your product manager replies: "Twenty weeks is too long; we have a launch in eight." How do you respond?',
        difficulty: 'intermediate',
        keyPoints: [
          'Acknowledge the launch and look for a smaller first step, such as quarantining the worst flaky tests, that recovers most of the time quickly',
          'Point out that the waste also slows the launch work itself',
          'Offer timing options: start after launch, or allocate a small fixed share of capacity',
          'Mention the risk dimension: a re-run culture before a launch increases the chance of shipping a real failure',
        ],
      },
    ],
    prerequisites: ['Basic arithmetic with rates', 'Engineering toil'],
    versions: [],
    references: [
      { title: 'Site Reliability Engineering (Google): Eliminating Toil', url: 'https://sre.google/sre-book/eliminating-toil/', kind: 'book' },
      { title: 'Martin Fowler: Technical Debt Quadrant', url: 'https://martinfowler.com/bliki/TechnicalDebtQuadrant.html', kind: 'article' },
    ],
    hints: ['Convert the weekly loss to hours first, then apply the share of it that the fix removes.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'leadership-ownership-005',
    tags: ['decision-making', 'mistakes', 'accountability', 'learning'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'A technical decision of yours that turned out to be wrong',
    prompt:
      'Tell me about a significant technical decision you made, or strongly influenced, that turned out to be wrong. How did you realise it, what did you do about it, and what do you do differently now?',
    rubric: [
      { id: 'real-mistake', text: 'Chooses a genuine decision with real consequences, not a disguised strength such as "I worked too hard"', weight: 3, level: 'must' },
      { id: 'ownership', text: 'Takes clear personal ownership of their part, without blaming others or circumstances', weight: 3, level: 'must' },
      { id: 'reasoning-then', text: 'Explains the reasoning at the time fairly, including what they knew and what they missed', weight: 2, level: 'must' },
      { id: 'detection', text: 'Describes how the problem became visible, and whether it could have been detected earlier', weight: 2, level: 'senior' },
      { id: 'response', text: 'Acted on it: communicated early, limited the damage, and reversed or adapted the decision instead of defending it', weight: 3, level: 'must' },
      { id: 'sunk-cost', text: 'Shows awareness of sunk cost and of the cost of changing course versus continuing', weight: 2, level: 'senior' },
      { id: 'process-change', text: 'Changed how they make decisions afterwards in a concrete way, such as a spike, a pre-mortem, a written decision record or a reversibility check', weight: 2, level: 'senior' },
      { id: 'team-effect', text: 'Considers the effect on the team and how admitting the mistake shaped trust', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Cannot name a real mistake, or names one with no consequences',
      'Blames the team, the product manager or the vendor for a decision that was theirs',
      'Kept defending the decision long after the evidence was clear',
      'The lesson is vague, such as "I learned to be more careful"',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer.\n\nInterviewers ask this to see three things: whether you can recognise your own errors, whether you act on them quickly, and whether you learn something transferable. Seniority increases the reach of your decisions, so it also increases the cost of not admitting a wrong one.\n\nA strong story has this shape:\n\n1. **The decision and the reasoning at the time**, told fairly: it should sound like a reasonable call given what you knew, otherwise it is a story about carelessness.\n2. **The signal**: how it became clear it was wrong. Interviewers like candidates who noticed early, through metrics or a review, rather than through an outage.\n3. **The response**: you said so, early and plainly, you weighed changing course against continuing (without being anchored by what had already been spent), and you limited the damage.\n4. **The change in how you decide**: something concrete you now do, such as building a small spike before committing to an unfamiliar technology, running a pre-mortem, writing a decision record with the conditions that would make you revisit it, or asking whether a decision is cheap to reverse.\n\nPick a mistake big enough to matter but not one that suggests a lack of basic judgement or integrity.',
    productionImplications:
      'Teams copy how their senior engineers handle being wrong. If a lead defends a failing choice, others hide problems in their own work, and bad decisions persist longer. Writing decisions down with their assumptions and with explicit "revisit if" conditions makes reversal a planned event rather than a loss of face, and turns hindsight into evidence for the next decision.',
    misconceptions: [
      {
        claim: 'Admitting a significant mistake in an interview is risky and should be avoided.',
        correction:
          'Everyone experienced has made wrong calls. A candidate who cannot name one appears either inexperienced or lacking self-awareness.',
      },
      {
        claim: 'Having spent months on an approach is a reason to continue with it.',
        correction: 'Past cost is spent either way. The decision should compare the future costs and benefits of continuing with those of changing course.',
      },
    ],
    modelAnswer:
      '**Situation.** At a mid-sized insurer (fictional) I was the lead on a new claims service, and I chose a document database for it, because the claim forms varied a lot by product and a flexible schema looked like a good fit.\n\n**Task.** The decision was mine; the team had leaned the same way but I made the call.\n\n**Action.** Within four months the reporting requirements arrived: finance needed joins across claims, policies and payments, and consistent totals. We started building aggregation pipelines and nightly exports, and our first month-end report disagreed with the ledger by a few hundred records. I recognised that the problem was not the implementation but my choice: I had optimised for the shape of the input and not for how the data would be queried, and I had not asked finance what they needed. I told my manager and the product owner that week, in writing, with two options: keep the document store and build a reporting pipeline, or move the core claim data to PostgreSQL with a JSON column for the variable form fields. I estimated both; the migration was six weeks but removed the reconciliation problem, and the pipeline was cheaper now and more expensive forever. We chose the migration, and I led it with a dual-write period and a daily comparison.\n\n**Result.** We switched over in seven weeks, and month-end reports have matched the ledger since. What I do differently: for any storage decision I now write down the top read and reporting patterns from every consumer before choosing, and for unfamiliar technology I run a short spike against the hardest query, not the easiest write.',
    followUps: [
      {
        prompt: 'How did you decide between continuing with the original approach and changing course?',
        difficulty: 'intermediate',
        keyPoints: [
          'Compared future costs of both paths, not the effort already spent',
          'Quantified the ongoing cost of continuing, such as reconciliation work and defects',
          'Considered reversibility and risk of the migration itself',
          'Involved the people who owned the decision and the budget',
        ],
        modelAnswer:
          'I tried to ignore what we had already built and compare only what lay ahead. Continuing meant a reporting pipeline now plus permanent reconciliation work, which finance estimated at two days a month, and a standing risk of wrong figures. Changing meant six weeks of migration with its own risk, which we could reduce with dual writes and a comparison job. Put side by side, the migration paid for itself within a year and removed a correctness risk, so it was not close. The product owner and my manager made the call with me, because it cost them six weeks of features.',
      },
      {
        prompt: 'Tell me about a decision where you deliberately chose a solution you knew might be wrong. How did you make that safe?',
        difficulty: 'advanced',
        keyPoints: [
          'Identified that the decision was reversible, or made it reversible through an abstraction, a flag or a limited scope',
          'Stated the assumptions and the signals that would show it was wrong',
          'Set a review point or a trigger in advance',
          'Explained the trade-off of deciding quickly versus waiting for more information',
        ],
        modelAnswer:
          'On a later project we had to pick a message broker before we knew our real throughput. Instead of a month of evaluation, I picked the one the platform team already operated and wrote down why, with one explicit assumption: under five thousand messages a second for the first year. I kept the broker behind a small interface in our services and added a throughput dashboard with an alert at sixty percent of that number. The decision record said we would revisit it if the alert fired or if we needed ordered replay. It has not fired yet. The point was to make a fast decision safe rather than a slow decision perfect.',
      },
    ],
    prerequisites: ['The STAR method'],
    versions: [],
    references: [
      { title: 'Michael Nygard: Documenting Architecture Decisions', url: 'https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions', kind: 'article' },
      { title: 'Site Reliability Engineering (Google): Postmortem Culture: Learning from Failure', url: 'https://sre.google/sre-book/postmortem-culture/', kind: 'book' },
    ],
    estimatedSeconds: 360,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references'],
      limitations:
        'Behavioural guidance read for balance, not verified fact. Nygard\'s ADR format and the blameless postmortem principles were checked; the sunk-cost point is general reasoning. The document-database story is fictional.',
      fingerprint: '7432a593efa235bb',
    },
  },
  {
    id: 'leadership-ownership-006',
    tags: ['prioritization', 'trade-offs', 'risk-assessment', 'stakeholders'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Three urgent requests and capacity for one',
    prompt:
      'You are the tech lead of a team of five engineers owning a payments service. In the same week, three requests arrive:\n\n1. The security team reports a medium-severity finding: an internal endpoint exposes customer data to any authenticated employee. They ask for a fix within 30 days.\n2. Product needs a new payout option for a partner launch in six weeks, estimated at four engineer-weeks.\n3. On-call engineers report that manual retries of stuck payouts take about six hours a week, and one retry last month paid a customer twice.\n\nThe team realistically has capacity for one of these in the next two weeks. How do you prioritise, and how do you communicate the decision?',
    rubric: [
      { id: 'clarify', text: 'Clarifies before deciding: real deadlines and their reasons, size of each item, whether partial or interim measures exist', weight: 2, level: 'must' },
      { id: 'risk-impact', text: 'Assesses each item by impact and risk, recognising that the double payout is a correctness and money-loss risk, not only toil', weight: 3, level: 'must' },
      { id: 'not-either-or', text: 'Looks for options beyond picking one: interim mitigations (restricting endpoint access, a guard against duplicate retries), sequencing, splitting', weight: 3, level: 'must' },
      { id: 'explicit-decision', text: 'Reaches an explicit, reasoned order and states what will not be done and when it will be', weight: 2, level: 'must' },
      { id: 'decision-rights', text: 'Involves the right owners: product for the launch, security for the risk acceptance, their manager for capacity, and does not silently trade off risk on others\' behalf', weight: 2, level: 'senior' },
      { id: 'communication', text: 'Communicates the decision in writing with the reasoning, the trade-offs and the dates, to all three parties', weight: 2, level: 'senior' },
      { id: 'capacity', text: 'Questions the capacity constraint itself: help from another team, deferring lower-value work already in progress', weight: 1, level: 'senior' },
      { id: 'systemic', text: 'Addresses why three urgent items collided: planning buffer for operational work, a standing intake process', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Prioritises the feature because product is the loudest stakeholder, without weighing the risks',
      'Dismisses the security finding because it is only medium severity',
      'Treats the double payout as an on-call annoyance',
      'Decides alone and informs the other parties when they ask',
      'Promises all three on the original dates',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer. One defensible outcome is described below.\n\n**Clarify first.** Why six weeks for the launch: a contract date or a target? Can the security exposure be reduced without the full fix? How often do stuck payouts happen, and what made the double payment possible?\n\n**Assess by impact and risk, not by who asked.**\n\n- The double payout is the most dangerous item: money leaves the company incorrectly, and the mechanism that allowed it still exists. A small guard (an idempotency check on the retry tool, or disabling manual retry of payouts already sent to the bank) may remove most of the risk in a day or two.\n- The security finding has a deadline and real exposure, but often an interim control: restrict the endpoint to the roles that need it, or add access logging, while the proper fix is scheduled within the 30 days.\n- The launch has the largest effort and a date, but six weeks with four weeks of work leaves some room if it starts in week two or three.\n\n**A plausible plan.** Days 1 to 3: the duplicate-retry guard and the interim access restriction. Then the payout option, with the full security fix scheduled to land within the 30 days, perhaps with help from one engineer of a neighbouring team. The rest of the toil reduction goes into the next planning cycle with its cost written down.\n\n**Communicate.** A short written note to product, security and the manager: what will be done, in which order, why, what is deferred and until when, and what each party needs to accept. Risk acceptance belongs to the risk owner, not to the tech lead alone.',
    productionImplications:
      'Collisions like this recur when plans assume all capacity goes to features. Teams that reserve a share of capacity for operational and security work, and track toil explicitly, have room to absorb such weeks. Every manual operational procedure that moves money should have an idempotency guard; the double payout is a signal of a missing control, and its fix should be treated as an incident action item with an owner and a date.',
    misconceptions: [
      {
        claim: 'Prioritisation means choosing one item and saying no to the others.',
        correction:
          'Interim mitigations, splitting and sequencing often allow the most important risk on each item to be addressed quickly, with the remaining work scheduled openly.',
      },
      {
        claim: 'A medium-severity security finding can wait until there is spare capacity.',
        correction:
          'It has an agreed remediation deadline, and accepting the risk beyond it is a decision for the risk owner, not something that happens by default.',
      },
    ],
    modelAnswer:
      'I would not start by picking one. First I would clarify: is the launch date contractual, can the endpoint exposure be reduced with a configuration change, and what exactly allowed the double payout?\n\nThen I would rank by risk. The double payout worries me most, because money can leave incorrectly again tomorrow, and the guard is probably small: make the retry tool refuse payouts the bank has already acknowledged. For the security finding there is likely an interim control, restricting the endpoint to the two roles that need it, which takes the exposure down within days while the proper fix is planned inside the thirty days. So my plan would be: the first three days on the retry guard and the access restriction, then the payout option, which still fits in the six weeks, with the full security fix slotted to land before its deadline, and I would ask my manager whether a neighbouring team can lend one engineer for it.\n\nI would write this up in one note to product, security and my manager, with the order, the reasons, what is deferred and to when, and an explicit question to security whether they accept the interim control. And afterwards I would raise why we had no slack: we should reserve some capacity for operational and security work each cycle.',
    followUps: [
      {
        prompt: 'The product manager escalates to your director, saying engineering is delaying a partner launch for "internal clean-up". What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Stays calm and treats it as a legitimate escalation rather than a betrayal',
          'Brings the written plan showing the launch is still on schedule and why the first days go to risk reduction',
          'Frames the double payout and the data exposure in business terms: money lost, regulatory exposure',
          'Accepts the director\'s decision if they reorder, provided the risk acceptance is explicit and recorded',
        ],
        modelAnswer:
          'I would welcome the director looking at it, because that is the right forum if we disagree. I would bring the note I had already sent: the launch still lands on the date, three days go first to stopping a duplicate payout and closing a customer data exposure. I would describe those in business terms, money paid out twice and customer data visible to every employee, rather than as clean-up. If the director still wants the launch work first, that is their call, and I would ask for the risk acceptance on the payout and the security finding to be recorded with them as the owner, and add whatever monitoring I can to catch a repeat.',
      },
      {
        prompt: 'This kind of collision happens every quarter. What would you change in how the team plans?',
        difficulty: 'expert',
        keyPoints: [
          'Reserve explicit capacity for operational, security and reliability work, sized from historical data',
          'Maintain a visible list of operational risks and toil with estimated cost, reviewed in planning',
          'Agree with stakeholders in advance how urgent unplanned work is handled and who decides',
          'Measure interrupts and toil over time to support the reserve and show its effect',
        ],
        modelAnswer:
          'I would stop planning as if all capacity were for features. Looking back over a few quarters usually shows how much went to unplanned operational and security work, often a fifth or more, so I would reserve that share explicitly and agree it with product. Alongside it I would keep a visible risk and toil register with rough costs, reviewed in each planning session, so items like the retry tool get fixed before they hurt someone. And I would agree a simple rule in advance for urgent requests: who decides, and what gets displaced. Then I would track interrupts per week to show whether the reserve is the right size.',
      },
    ],
    prerequisites: ['Risk assessment', 'Idempotency', 'Stakeholder communication'],
    versions: [],
    references: [
      { title: 'The Staff Engineer\'s Path (Tanya Reilly)', kind: 'book', locator: 'Chapter 4, Finite Time' },
      { title: 'Site Reliability Engineering (Google): Eliminating Toil', url: 'https://sre.google/sre-book/eliminating-toil/', kind: 'book' },
    ],
    estimatedSeconds: 540,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references'],
      limitations:
        'Prioritisation guidance read for balance, not verified fact. The SRE book toil chapter was read (toil definition, 50 percent goal); Reilly chapter 4 title came from a listing and the book was not read. The reserve of capacity is judgement.',
      fingerprint: 'f75d2926a1615d42',
    },
  },
  {
    id: 'leadership-ownership-007',
    tags: ['architecture-decisions', 'one-way-door', 'conflict-resolution', 'decision-records'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Deciding between two senior engineers on a hard-to-reverse change',
    prompt:
      'You are the technical lead for a fictional bank\'s ledger service. Two respected senior engineers disagree strongly. One proposes moving the ledger to an event-sourced design with a new event store, arguing it will give a complete audit history and make new projections cheap. The other wants to keep the relational ledger and add an append-only audit table, arguing that the team has no event-sourcing experience and the migration risk is high. Both have written long documents; the discussion has become personal, and the team is waiting for a decision.\n\nHow do you reach and communicate a decision? If you have faced a comparable situation, describe it.',
    rubric: [
      { id: 'reversibility', text: 'Recognises that this is a costly, hard-to-reverse decision and adapts the process: more evidence, wider review, explicit decision owner', weight: 3, level: 'must' },
      { id: 'requirements', text: 'Grounds the decision in requirements and constraints (audit and regulatory needs, query patterns, team skills, migration risk) rather than in the merits of either technology in general', weight: 3, level: 'must' },
      { id: 'fair-process', text: 'Runs a fair process: both options assessed against the same criteria, each engineer able to state the other\'s case, decision criteria agreed before the decision', weight: 3, level: 'must' },
      { id: 'de-personalise', text: 'Addresses the personal conflict directly and privately, separating the people from the positions', weight: 2, level: 'senior' },
      { id: 'reduce-uncertainty', text: 'Reduces uncertainty cheaply before committing: a time-boxed spike, a prototype on real data, a smaller first step', weight: 2, level: 'senior' },
      { id: 'decision-record', text: 'Records the decision, alternatives, reasons and the conditions under which it would be revisited', weight: 2, level: 'senior' },
      { id: 'after-decision', text: 'Handles the aftermath: the engineer whose option was not chosen is respected and has a meaningful role, and the team commits', weight: 2, level: 'staff' },
      { id: 'middle-paths', text: 'Considers intermediate designs, such as an append-only ledger with outbox events, that capture most benefits at lower risk', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Picks the option they personally prefer and announces it',
      'Lets the disagreement run indefinitely to avoid upsetting either engineer',
      'Decides by vote of the team for a decision with regulatory and financial risk',
      'Treats event sourcing or relational design as inherently better regardless of context',
      'Ignores the personal conflict, or discusses it in front of the team',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer.\n\nThis question tests decision leadership under conflict on a decision that is expensive to undo. The quality of the process matters as much as the outcome, because the team must live with it and the losing side must still commit.\n\n**Separate the people from the problem.** Talk to each engineer privately first. Acknowledge their expertise, name the tone problem, and agree on how the decision will be made.\n\n**Agree criteria before options.** What does the ledger actually need? For example: regulatory audit trail and retention, the ability to reconstruct balances at any past date, read patterns and latency, operational maturity, migration risk, team skills, cost. Weigh them with the stakeholders who own them (risk, compliance, operations).\n\n**Compare options against those criteria, including middle paths.** An append-only, double-entry ledger in PostgreSQL already never updates postings and can reconstruct any historical balance; adding a transactional outbox gives downstream projections an event stream (the relay may publish a message more than once, so projections must be idempotent). That may deliver most of the audit and projection benefits without replacing the store. Full event sourcing brings strengths (temporal queries, rebuilding projections) and costs (replaying old events through changed code and rules, eventual consistency of read models, snapshotting, new operational tooling).\n\n**Buy information cheaply.** A two-week spike that replays a month of real postings through each design, measuring the hardest query and the migration path, often settles more than another round of documents.\n\n**Decide and record.** The tech lead (or the named owner) decides, with the reasoning in an architecture decision record, including what was rejected and why, and the signals that would trigger a revisit.\n\n**After the decision.** Ask the engineer whose option lost to own the part where their concern matters most, such as the audit requirements or the risk mitigation plan.',
    productionImplications:
      'A ledger is a system of record; a botched migration produces wrong balances that may take months to discover and must be remediated with customers and regulators. Hard-to-reverse decisions therefore deserve a staged path: prototype, shadow run against the existing ledger with daily reconciliation, gradual cut-over with a rollback plan. Decisions made by attrition, where the most persistent voice wins, tend to be revisited repeatedly; a recorded decision with explicit revisit criteria ends the debate without suppressing future evidence.',
    misconceptions: [
      {
        claim: 'A good technical leader resolves such disputes by knowing which technology is better.',
        correction:
          'Which design is better depends on requirements and constraints. The leader\'s job is to make those explicit and run a process both sides can trust.',
      },
      {
        claim: 'Only event sourcing provides a complete audit history of a ledger.',
        correction:
          'An append-only ledger, where postings are never updated or deleted and corrections are new postings, also provides a complete history. Event sourcing adds other properties, at a cost.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional digital bank I led the ledger team when two senior engineers clashed over exactly this: event sourcing versus an append-only relational ledger. Their review comments had become sharp, and the team was stalled.\n\n**Task.** The decision was mine as tech lead, and it was hard to reverse, so I needed a process both would accept.\n\n**Action.** I met each of them privately first. I told each that I valued their view, that the tone was hurting the team, and how I intended to decide. Then I ran a session with both and our compliance partner to agree criteria before discussing options: reconstruct any balance at any past date, seven-year retention, the three heaviest queries, migration risk, and what the team could operate at three in the morning. I asked each engineer to write the strongest case for the other\'s option, which cooled things noticeably. Compliance confirmed that an immutable posting history met their requirement, which removed the main argument that only event sourcing would do. We then ran a two-week spike replaying one month of production postings through both designs. Event sourcing handled projections elegantly but our historical balance query needed snapshots we had not designed, and the migration plan was four months with a long dual-run. I chose the append-only relational ledger with a transactional outbox for downstream projections, and wrote a decision record with the reasons and two revisit triggers: a requirement for many new read models, or the outbox becoming a bottleneck. I asked the engineer who had proposed event sourcing to design the outbox and event schema, because his thinking about events was the strongest on the team.\n\n**Result.** We shipped the immutable ledger in six weeks, with no balance discrepancies at the first audit. The two engineers worked well together on it, and a year later the event stream from the outbox supported three new projections, which was most of what event sourcing had promised.',
    followUps: [
      {
        prompt: 'The engineer whose proposal was not chosen remains disengaged and keeps raising the topic in design reviews. What do you do?',
        difficulty: 'expert',
        keyPoints: [
          'Talks to them privately and early, with specific observations of the behaviour',
          'Acknowledges the disappointment and checks whether new evidence has emerged, which would be legitimate to raise through the revisit criteria',
          'Is clear that reopening a recorded decision without new evidence costs the team, and asks for commitment',
          'Gives them meaningful ownership where their expertise matters',
          'Escalates to their manager only if the behaviour continues after a clear conversation',
        ],
        modelAnswer:
          'I would talk to him privately soon, before it hardens. I would say what I have noticed, the topic coming back in three reviews, and ask how he feels about the decision. Usually there is disappointment, and sometimes there is a new argument. If there is new evidence, the decision record has revisit criteria, and I would genuinely look at it against them. If there is not, I would be direct: the decision is made, reopening it in every review costs the team, and I need him to commit. I would also make sure he has ownership of something that matters, in our case the event schema, because disengagement often comes from feeling sidelined. If nothing changed after that, I would involve his manager, and tell him first.',
      },
      {
        prompt: 'Your director says: "Just let the team vote." Why might you push back, and when would a vote be appropriate?',
        difficulty: 'expert',
        keyPoints: [
          'A vote counts preferences, not evidence; it ignores weighting by expertise and by who carries the risk',
          'Regulatory and financial risks have owners outside the team, whose input a vote does not capture',
          'A vote creates winners and losers without a recorded rationale, and is easily reopened',
          'Votes suit decisions with comparable options, low stakes and team-local impact, such as tooling or conventions',
        ],
        modelAnswer:
          'For this decision I would push back politely. A vote counts preferences, but the choice depends on evidence and on risks that partly belong to people outside the team, compliance and finance, who would not be voting. It also produces a result without reasons, which is easy to reopen and hard to learn from later. I would propose instead that I decide against criteria we agreed together, and record why. Votes are fine when the options are comparable, the stakes are low and the impact stays within the team, such as choosing a test library or a code style rule.',
      },
    ],
    prerequisites: ['Architecture decision records', 'Event sourcing basics', 'Double-entry ledgers'],
    versions: [],
    references: [
      { title: 'Michael Nygard: Documenting Architecture Decisions', url: 'https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions', kind: 'article' },
      { title: 'Martin Fowler: Event Sourcing', url: 'https://martinfowler.com/eaaDev/EventSourcing.html', kind: 'article' },
      { title: 'Chris Richardson: Pattern: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
      { title: 'Getting to Yes (Roger Fisher and William Ury)', kind: 'book', locator: 'Chapter 2, Separate the People from the Problem' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation', 'rubric'],
      limitations:
        'Event sourcing capabilities and costs checked against Fowler; ADR format against Nygard; outbox against microservices.io. The comparison of the two designs for a ledger and the process advice are judgement. Getting to Yes chapter 2 was confirmed by title only.',
      fingerprint: '2b85d70a3ea9c986',
    },
  },
])
