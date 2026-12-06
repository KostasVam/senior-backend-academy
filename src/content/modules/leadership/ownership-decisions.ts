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
      '**Situation.** At a fictional lender I will call Meridian Lending, I was the lead engineer for the service that accrues daily interest on about 600,000 loan accounts and feeds the general ledger. I inherited it after a reorganisation; it worked, but correctness was assumed, not shown.\n\n**Task.** My manager\'s brief was to keep it running and deliver a new product type. I decided the real task was wider: I had to be able to prove on any morning that last night\'s figures were right.\n\n**Action.** Three things, and nobody had asked for the first. I built a daily reconciliation that recomputed a sample of 5,000 accounts with an independent implementation and compared the total posted with the total the ledger received, and it alerted me and a finance analyst on any difference. Second, I sat with two people from finance to turn their spreadsheet examples into forty golden-master cases, including leap days and back-valued payments, and those ran on every build. Third, I added the rule version and input hash to every posting, so any historical figure could be recomputed. I also wrote the rerun runbook and rotated a second engineer through on-call until she could run a correction without me.\n\n**Result.** Four months later the reconciliation caught a difference of 31 EUR across 212 accounts on the first night after a rate-table change, before statements went out. We fixed it the same day and posted adjustments. Whether to notify those customers was not my decision, so I took the exact figures to finance and compliance. Looking back, I would have built the reconciliation before the new product, not in parallel; I was lucky with the order in which things broke.',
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
    review: { status: 'draft', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-ownership-002',
    tags: ['build-vs-buy', 'decision-making', 'total-cost', 'risk-assessment'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Build versus buy for a reconciliation capability',
    prompt:
      'Your company, a fictional payments provider called Tallybridge, needs automated reconciliation between its ledger and eleven bank and processor statement feeds. Today two analysts do it in spreadsheets. A vendor offers a reconciliation product; two of your engineers are keen to build one, and estimate three months. The head of finance wants a recommendation from you in two weeks.\n\nHow do you reach a recommendation, and how do you present it? If you have made a comparable decision, describe it.',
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
      '**Situation.** At a fictional payments provider, Tallybridge, reconciliation of eleven bank feeds was done by two analysts in spreadsheets, and month-end close was slipping. A vendor had pitched to finance, two of my engineers wanted to build, and I was asked for a recommendation in two weeks.\n\n**Task.** I owned the recommendation, not the final decision, which belonged to the head of finance and my director. My job was to make it a decision on evidence.\n\n**Action.** In the first three days I sat with the analysts and wrote down the matching rules they applied; there were about thirty, and six were many-to-one matches the engineers\' estimate had not included. I asked the engineers to spike the hardest feed for three days, and asked the vendor to run the same feed in a trial. I asked security and procurement early how long onboarding would take, because that was the vendor\'s hidden lead time. Then I put both options into a three-year cost table: the build came to roughly nine months once the exception UI, audit trail and eleven adapters were counted, plus about a third of an engineer per year afterwards; the vendor was a licence plus about six weeks of integration. I wrote one page recommending that we buy, behind an interface of our own, with an exit clause for our data. I said what would change my mind: a failed trial on the many-to-one rules, or a refusal on data residency.\n\n**Result.** Finance agreed. We were live on eight feeds in ten weeks and month-end close went from six days to three. I talked to the two engineers before the decision was announced, showed them the numbers, and one of them led the integration. One thing I got wrong: I underestimated rule configuration, which took twice the vendor\'s figure, and I now ask reference customers for that number specifically.',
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
    review: { status: 'draft', method: 'reasoning', on: '2026-12-06' },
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
      '**Situation.** At a fictional lender, Northwind Credit, sales was negotiating with a partner bank that wanted our loan servicing behind their brand. I was asked on a Monday how long the integration would take, for a contract meeting on Friday. The partner\'s API documentation was a draft, and nobody knew whether their settlement files would fit our reconciliation.\n\n**Task.** I had to give a number the commercial team could use in a contract discussion, without pretending to know what I did not.\n\n**Action.** I first asked what the estimate was for: they needed to know whether a go-live in the next quarter could be promised. I broke the work into six parts and found that two carried nearly all the uncertainty: the partner\'s authentication and data model, and the settlement file format. I spent two days on those. I got sandbox credentials and made one end-to-end call, and I asked the partner for three real settlement files and ran them through our parser. That turned one unknown into a known two-week task and exposed that the other was worse than assumed. On Friday I presented ten to sixteen weeks, most likely twelve, with three written assumptions, the main one being a stable partner API by week three. I said plainly that the end of the quarter was possible only without the reporting module, and offered that as a scope option. I proposed checkpoints at weeks three and six where I would re-estimate.\n\n**Result.** The contract was signed with a two-phase scope. At week three the API was not stable; I reported a two-week slip that day, with the option of mocking it to keep other work moving, which we took. We went live in week thirteen, and reporting followed five weeks later. Since then I keep a list of my estimates against actuals; it showed me that I consistently underestimate work that depends on another company, so I now widen that part of the range on purpose.',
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
    review: { status: 'draft', method: 'reasoning', on: '2026-12-06' },
  },
])
