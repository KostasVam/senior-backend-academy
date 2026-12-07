import { definePrimers } from '@/content/define'

export default definePrimers('leadership', [
  {
    subtopic: 'ownership-decisions',
    summary:
      'Technical leadership questions test whether you take responsibility for outcomes, not only for code: you frame the problem, weigh options under uncertainty, decide, and stay accountable for the result. There is no single right answer. The interviewer is judging the quality of your reasoning and what you did, from a real example.\n\nThe themes are decisions that cost something: build versus buy, how much risk to accept, how to estimate honestly, what to do first and what to refuse, and how much technical debt to carry on purpose.',
    keyPoints: [
      'Ownership is end to end: you care about the problem staying solved in production, including operations, cost, documentation and the people who inherit it. Strong stories include a thing you owned that nobody assigned and the follow-through after launch.',
      'Decision-making: state the problem and constraints, list real alternatives including doing nothing, compare them on explicit criteria, decide, and record why. An **architecture decision record** captures context, decision and consequences so the reasoning survives the people.',
      'Distinguish reversible decisions (decide fast, with less input) from irreversible ones (slow down, gather evidence, prototype). Matching the effort to the reversibility is a mark of seniority.',
      'Build versus buy: weigh total cost of ownership, differentiation, integration and lock-in, the exit path, and the team\'s capacity to operate it. Build what is core to the business; buy or adopt what is commodity.',
      'Risk assessment names what could go wrong, its likelihood and impact, and what you will do about it: mitigate, accept, transfer or avoid. Show the early signals you would watch and the fallback you prepared.',
      'Estimation: give ranges with stated assumptions rather than a single date, split work to expose unknowns, and update as you learn. Distinguish an estimate from a commitment, and raise a slipping date early with options.',
      'Prioritisation uses impact, effort, risk and deadlines in a transparent way, and includes saying no or later, with the reasoning shared with the people affected.',
      'Technical debt is a deliberate loan: take it for a stated benefit, record it, and repay it where it slows delivery or raises risk. Make the cost visible in business terms (incidents, lead time) to get time to fix it.',
    ],
    pitfalls: [
      'Telling a story in which "we" did everything, so the interviewer cannot tell what you decided or did. Seniority is visible in your specific part.',
      'Presenting a decision as obvious, with no alternatives or trade-offs. It suggests you did not weigh anything, or cannot explain how.',
      'Giving a single date as an estimate and later defending it instead of reporting the change early.',
      'Describing technical debt only as a nuisance to be removed. Without a link to cost and risk, it never wins a priority discussion.',
      'Choosing to build because it is more interesting, or to buy to avoid ownership, without a total-cost argument.',
    ],
    interviewAngle:
      'Interviewers want a specific decision you made, the options you considered, the criteria, the risk you accepted and what happened, including what you would change. Strong evidence is a clear role, alternatives that were real, a trade-off made with reasoning, a recorded decision, and honest results, including a miss. They listen for scale of scope (team, several teams, organisation), how you handled uncertainty, and whether you learned and changed your approach.',
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation'],
      limitations:
        'Interview and leadership guidance, read for balance and internal consistency, not verified fact. The ADR contents (Nygard) were checked; build-versus-buy, estimation, risk and debt advice are judgement and were not checked against a source.',
      fingerprint: '535141528e14bcc9',
    },
  },
  {
    subtopic: 'collaboration-influence',
    summary:
      'Senior and staff engineers multiply their impact through other people. These questions test how you grow others, how you disagree without damage, how you handle unclear or contested requirements, and how you get work done across teams where you have no authority.\n\nInterviewers look for evidence of influence by reasoning, data and relationships, not by rank, and for the humility to be persuaded or to commit once a decision is made.',
    keyPoints: [
      'Mentoring grows capability, not dependence: set goals with the person, give context and the reasoning behind decisions, let them struggle productively, and delegate real, visible work with support. Evidence is someone you helped reach a measurable next step.',
      'Code review feedback is specific, about the code and not the person, and explains the reason. Separate blocking issues from suggestions, ask questions where you are unsure, acknowledge good work, and keep turnaround fast.',
      'Disagreeing with stakeholders: understand their goal and constraints first, state the concern with evidence and its cost, offer an alternative, and escalate only when needed and openly. Once decided, **disagree and commit** and support the outcome.',
      'Challenging requirements means asking about the underlying problem and the outcome, not just the stated solution; propose a smaller or cheaper way to reach the goal, with the trade-off explained in business terms.',
      'Ambiguity: reduce it by defining the problem, listing assumptions and unknowns, running a small experiment or spike, and agreeing a first increment, rather than waiting for clarity or guessing silently.',
      'Cross-team dependencies: make the dependency explicit early, agree on interfaces, owners and dates, align incentives (what is in it for the other team), and escalate with options, not complaints, when blocked.',
      'Communicating trade-offs: tailor the message to the audience, lead with the decision and its impact, give options with cost, risk and timeline, and state your recommendation. Avoid jargon with non-technical stakeholders.',
      'Influence without authority is built from credibility, written proposals and design reviews, early involvement of those affected, and following through on small commitments.',
    ],
    pitfalls: [
      'Describing a conflict as the other person being wrong and unreasonable. It shows no empathy, and the interviewer expects to work with you under disagreement.',
      'Escalating immediately or going around a colleague, which damages trust and removes the chance to resolve it directly.',
      'Mentoring by doing the work yourself, so the person never learns and you become a bottleneck.',
      'Delivering review comments as commands or style preferences without reasons, which creates defensiveness and slow reviews.',
      'Saying yes to every requirement and absorbing the cost, rather than testing the requirement and negotiating scope.',
    ],
    interviewAngle:
      'Interviewers ask for a time you disagreed, mentored someone, or were blocked by another team, and listen for the behaviours: understanding the other side, using evidence, staying professional, committing after the decision, and a concrete outcome for the people and the product. Strong answers show your specific actions and words, the result for the other person, and what you changed afterwards. At staff level, they look for influence across teams and for building mechanisms (review practices, guidelines) rather than one-off persuasion.',
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation'],
      limitations:
        'Interview and leadership guidance, read for balance and internal consistency, not verified fact. Mentoring, review, disagree-and-commit and influence advice is judgement and was not checked against a source.',
      fingerprint: '66a794b3ccd2b5ab',
    },
  },
  {
    subtopic: 'delivery-incidents',
    summary:
      'These questions look at what you do when stakes and time pressure are real: an outage you had to lead, a migration you had to land, a legacy system you inherited, a deadline that could not move. Interviewers look for calm, clear priorities, honest communication and follow-through, and for the learning that changed the system.\n\nThey also expect you to show impact with evidence and to tell the story in a structure that makes your contribution easy to follow.',
    keyPoints: [
      'Incident ownership: take the role explicitly (commander, communicator or responder), mitigate first, keep stakeholders updated on a fixed cadence, and record a timeline. Afterwards drive a blameless review and the follow-up actions to completion.',
      'Leading a migration: define the end state and the reason, break it into reversible steps, run old and new in parallel with verification, set measurable cut-over and rollback criteria, communicate progress, and plan the decommissioning of the old system, which is often skipped.',
      'Legacy systems: understand before changing, add characterization tests around existing behaviour, make small safe changes, and strangle components gradually instead of rewriting. Respect that the system works and earns money.',
      'Delivering under pressure: renegotiate scope before quality or sustainability, cut features rather than corners, make the trade-offs explicit to stakeholders, and keep a record of the debt you chose to take with a plan to repay it.',
      'Measuring technical impact: tie work to outcomes such as latency, error rate, cost, lead time, incident count or developer hours saved, with a baseline and a result. A number with a before and after is more credible than an adjective.',
      '**STAR**: Situation and Task set the context briefly, Action is most of the answer and says what you did, Result gives the outcome with evidence and a lesson. Prepare several stories that each cover more than one theme.',
      'Calibrate scope to the level: describe the size of the system, the number of people and teams involved, the stakes, and where you led versus contributed.',
      'Include a failure or near miss, with what you learned and changed. Candidates who cannot name one appear unreflective.',
    ],
    pitfalls: [
      'Spending most of the answer on the situation and the technology, and one sentence on your actions and the result.',
      'Claiming a result with no measure, such as "much faster", or taking credit for a team outcome without separating your part.',
      'Telling an incident story that ends at the fix, with no mention of detection, communication, the review or what changed afterwards.',
      'Describing a heroic all-nighter as the success, when the stronger story is the design or process that made it unnecessary.',
      'Proposing a full rewrite of a legacy system as the default and ignoring migration risk and the cost of running two systems.',
    ],
    interviewAngle:
      'Interviewers probe your own story with follow-ups: what exactly did you do, what did you decide, what would you do differently, how do you know it worked. They look for composure, ownership beyond the technical fix, honest communication under pressure, evidence of impact and visible learning. A strong answer is structured (STAR), specific about your role and numbers, includes a trade-off or a mistake, and ends with a durable change, not only a resolved incident.',
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'claims'],
      limitations:
        'Interview guidance, not verified fact. The strangler approach, characterization tests and blameless review wording were checked against Fowler, Feathers and the Google SRE book; STAR, impact measurement and migration advice is judgement and was not checked.',
      fingerprint: '656afdb1685aacd8',
    },
  },
])
