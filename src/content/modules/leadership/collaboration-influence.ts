import { defineQuestions } from '@/content/define'

export default defineQuestions('leadership', 'collaboration-influence', [
  {
    id: 'leadership-collab-001',
    tags: ['stakeholder-disagreement', 'scope-negotiation', 'deadlines', 'trade-offs'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Disagreeing with a stakeholder about scope or a deadline',
    prompt:
      'Tell me about a time you disagreed with a product manager or business stakeholder about the scope or the deadline of a project. What was the disagreement, how did you handle it, and how did it end?',
    rubric: [
      { id: 'their-interest', text: 'Understood and can state the stakeholder\'s underlying interest, not only the position they took', weight: 3, level: 'must' },
      { id: 'evidence', text: 'Made the disagreement concrete with evidence: risks, data, an estimate breakdown, a past incident', weight: 3, level: 'must' },
      { id: 'options', text: 'Offered options with their trade-offs instead of a refusal', weight: 3, level: 'must' },
      { id: 'respect', text: 'Describes the other person respectfully and the conversation as a joint problem', weight: 2, level: 'must' },
      { id: 'decision-rights', text: 'Is clear about who owned the decision, and escalated openly if needed, not around the person', weight: 2, level: 'senior' },
      { id: 'commit', text: 'Committed fully to the outcome once decided, including when it went against them', weight: 2, level: 'senior' },
      { id: 'non-negotiables', text: 'Distinguished what was negotiable (scope, polish, sequence) from what was not (correctness of financial data, security, legal obligations)', weight: 2, level: 'senior' },
      { id: 'result-relationship', text: 'Reports the result for the project and for the working relationship, with a reflection', weight: 2, level: 'senior' },
      { id: 'systemic', text: 'Changed something so that the same conflict arises earlier or less often, such as how scope is agreed', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Casts the stakeholder as ignorant or as an adversary',
      'Tells a story in which they were simply right and the other side gave in',
      'Agreed in the meeting and then worked to a different plan, or delivered late without warning',
      'Escalated behind the person\'s back',
      'Cannot name what the stakeholder actually needed',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer. A story in which you were overruled, committed, and it went well or badly can be as strong as one in which your view prevailed.\n\nInterviewers use this question to see whether you can hold a technical position without turning it into a contest. The pattern that works:\n\n1. **Find the interest behind the position.** "It must ship on 1 March" is a position. The interest may be a regulatory date, a marketing commitment, or a bonus cycle. Different interests allow different solutions.\n2. **Replace opinion with evidence.** "That is too risky" invites a counter-opinion. A breakdown that shows which part of the scope carries which risk invites a decision.\n3. **Bring options.** Usually three: the full scope on a later date, a reduced scope on the requested date, and a staged delivery. State what each costs.\n4. **Be explicit about non-negotiables,** and keep that list short so that it is believed. In financial systems: no release of a calculation that has not been reconciled.\n5. **Respect decision rights.** If the decision is theirs, make sure they decide with the facts. If you escalate, say so and go together.\n6. **Disagree and commit.** Once decided, deliver as if it had been your idea, and report the risks you predicted as facts if they materialise, without "I told you so".',
    productionImplications:
      'Most delivery failures blamed on "unrealistic deadlines" are failures of this conversation: the risk was felt by engineers but never put on the table in a form a stakeholder could act on. A written options note, sent before the meeting, changes the dynamic from a negotiation about effort to a decision about trade-offs, and it leaves a record. Protect a small set of quality gates as non-negotiable and be generous with everything else; an engineer who calls everything non-negotiable is routed around.',
    misconceptions: [
      {
        claim: 'Pushing back on a deadline shows a lack of commitment.',
        correction: 'Surfacing a risk early, with options, is what commitment to the outcome looks like. Silence followed by a late miss is the opposite.',
      },
      {
        claim: 'The goal of the story is to show that you won the argument.',
        correction: 'The goal is to show judgement and collaboration. Being overruled gracefully and delivering is a strong story.',
      },
    ],
    modelAnswer:
      '**Situation.** At a consumer lender (fictional), product wanted a new repayment-holiday feature live by 1 March. My estimate with the full scope, which included recalculating schedules for existing loans, was mid-April. The product manager felt engineering was being cautious again.\n\n**Task.** I was the tech lead. The date was her call, but the correctness of the schedules was mine, and I needed her to decide with a clear view of the risk.\n\n**Action.** Before arguing I asked why 1 March. It turned out the date came from a commitment to a regulator about *offering* the holiday to new applicants, not about existing loans. That changed the problem. I broke the scope into four parts with effort and risk for each, and showed that recalculating existing loans was 60 percent of the effort and nearly all of the risk, because it needed a reconciled migration. I sent her a one-page note with three options: everything in mid-April; new applications on 1 March and existing loans in a second release on 15 April; or everything on 1 March without the reconciliation run, which I wrote that I could not recommend and why. We met, and she chose the second option. She also asked whether support could handle requests from existing customers manually for six weeks, which I had not thought of, and we checked that with operations together.\n\n**Result.** We shipped the first phase on 27 February and the second on 17 April, two days late, which I flagged a week ahead. No schedule corrections were needed. What I took from it: I had spent a week being annoyed about a date before asking where it came from. Since then, a new deadline gets that question on day one, and she and I agreed to split scope into "date-bound" and "follow-up" at kick-off.',
    followUps: [
      {
        prompt: 'Tell me about a time you were overruled. What did you do next?',
        difficulty: 'advanced',
        keyPoints: [
          'States the decision and the reasoning of the person who made it fairly',
          'Committed visibly: no passive resistance, no reopening the decision with the team',
          'Reduced the risk they had predicted within the chosen path, such as extra monitoring or a rollback plan',
          'Reports honestly what happened, including if they turned out to be wrong',
        ],
        modelAnswer:
          'On another project I argued for delaying a launch by two weeks to finish a load test, and my director decided to launch on the date, because a partner campaign was already booked. I told him I disagreed and that I would make the launch work. With the team I did not relitigate it; I said this is the decision and here is how we reduce the risk. We added a feature flag to limit traffic to twenty percent on day one, extra dashboards, and a rollback rehearsal. The launch held. One endpoint did degrade at peak, the flag let us throttle it, and we fixed it in two days. In hindsight his call was reasonable: the campaign mattered more than I had weighed, and the mitigations covered most of what the load test would have shown.',
      },
      {
        prompt: 'What do you do when the stakeholder insists on an option that you consider unsafe for customers\' money?',
        difficulty: 'expert',
        keyPoints: [
          'Separates preference from a real non-negotiable and can explain the concrete harm',
          'Puts the risk in writing with the specific consequence, and proposes the smallest safe alternative',
          'Escalates transparently to the person who can own the risk (their manager, risk or compliance), together with the stakeholder where possible',
          'Accepts a documented risk decision by the accountable owner, except for illegal or clearly harmful actions',
          'Stays professional and keeps the relationship workable',
        ],
        modelAnswer:
          'First I check myself: is this unsafe, or is it only not how I would do it? If it is unsafe, for example posting a new interest calculation that has not been reconciled, I say so in concrete terms: this is what could go wrong, for how many accounts, and what a correction would cost. I propose the smallest thing that makes it safe, such as running in shadow mode for one cycle. If we still disagree, I tell the person that I think this risk is above both of us and suggest we take it together to whoever owns it, usually the head of the area or the risk function. I put my assessment in writing. If the accountable owner accepts the risk with open eyes, I implement it with every mitigation I can add. The line I would not cross is something illegal or deliberately misleading to customers, and in ten years I have not had to get there, because the written, concrete risk statement has always changed the conversation.',
      },
    ],
    prerequisites: ['The STAR method', 'Estimation with ranges'],
    versions: [],
    references: [
      { title: 'Getting to Yes (Roger Fisher and William Ury)', kind: 'book', locator: 'Chapter 3, Focus on Interests, Not Positions' },
      { title: 'The Staff Engineer\'s Path (Tanya Reilly)', kind: 'book', locator: 'Chapter 6, Why Have We Stopped?' },
    ],
    estimatedSeconds: 420,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-collab-002',
    tags: ['mentoring', 'code-review', 'feedback', 'growth'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'Mentoring through code review feedback',
    prompt:
      'Tell me about a time you helped another engineer grow through code review or mentoring. Include a situation where your feedback was difficult to give or was not well received at first. What did you do, and what changed?',
    rubric: [
      { id: 'specific-person', text: 'Tells a specific story about one person and one situation, with the starting point and the change', weight: 3, level: 'must' },
      { id: 'feedback-quality', text: 'Shows what good review feedback looked like: about the code and its effects, explained with reasons, prioritised (blocking versus optional)', weight: 3, level: 'must' },
      { id: 'adapted', text: 'Adapted the approach when written comments were not working, for example by talking or pairing', weight: 2, level: 'must' },
      { id: 'listened', text: 'Asked for and took into account the other person\'s view, including where the mentor was wrong or unclear', weight: 2, level: 'senior' },
      { id: 'autonomy', text: 'Aimed at the person\'s independence: asked questions, let them choose the solution, withdrew gradually', weight: 2, level: 'senior' },
      { id: 'outcome', text: 'Describes an observable outcome for the person (what they later did on their own) and not only for the code', weight: 2, level: 'senior' },
      { id: 'scale', text: 'Turned the experience into something that helps beyond one person: review guidelines, a checklist, examples, pairing rotation', weight: 2, level: 'staff' },
      { id: 'own-learning', text: 'Says what they themselves learned or changed in how they review', weight: 1, level: 'senior' },
    ],
    redFlags: [
      'Describes the other engineer with contempt or as a problem to be managed',
      'Equates mentoring with rewriting the code for them',
      'Reviews by leaving dozens of unprioritised comments, or by approving to avoid conflict',
      'Takes all the credit for the person\'s progress',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer; your story will have its own shape.\n\nThe question combines two skills: giving technical feedback that is usable, and noticing when the *way* you give it is the obstacle.\n\n**Usable review feedback**\n\n- Addresses the code and its consequences, not the author: "this query runs once per row, so a statement with 500 lines makes 500 round trips" and not "you did not think about performance".\n- Explains why, and links to the principle or the incident behind it, so that the author can apply it next time.\n- Is prioritised. Mark what blocks the merge and what is optional (many teams prefix optional remarks with "nit"). Thirty comments of equal weight hide the two that matter.\n- Acknowledges what is good, specifically.\n\n**When it does not land**\n\nText removes tone. Someone who receives a long review may read it as a verdict. The usual repair is to switch channel: talk, ask how the review came across, pair on the hardest point, and agree how to work together (earlier design discussion, smaller pull requests).\n\n**Mentoring beyond review**\n\nThe aim is that the person no longer needs you for this class of problem. Asking "what happens to this transaction if the second call fails?" teaches more than supplying the fix. Evidence of success is something the person did later without you.',
    productionImplications:
      'Code review is the most frequent feedback channel in engineering, so its tone sets a team\'s culture more than any stated value. Reviews that feel like judgement cause large, late pull requests and defensive authors, which reduces the defects review can find. Practical measures: a short team guideline on what blocks a merge, labels for comment severity, design discussion before large changes, automated formatting and linting so that humans do not argue about style, and a norm of moving to a call after two rounds of disagreement.',
    misconceptions: [
      {
        claim: 'A thorough review is one with many comments.',
        correction: 'A useful review makes the important issues unmistakable. Volume without priority buries them and discourages the author.',
      },
      {
        claim: 'Being kind in review means approving code with problems.',
        correction: 'Kindness is in how the problem is stated and in helping to fix it. Withholding a real concern is not kind to the author or to the next on-call engineer.',
      },
    ],
    modelAnswer:
      '**Situation.** A mid-level engineer, whom I will call Dara, joined my team at a company (fictional). Her first large pull request added a batch import to our payments service. It worked, but it loaded whole files into memory and wrapped the entire import in one transaction.\n\n**Task.** As the senior engineer on the team I reviewed it, and I wanted her to become someone who could own that part of the system.\n\n**Action.** My first attempt was poor. I left twenty-three comments in one evening, all correct and all at the same volume. The next day she had fixed the small ones and not touched the two that mattered, and she was noticeably quiet. So I asked her for half an hour, and began by saying that my review had been hard to use and asking how it had come across. She said it read as "everything is wrong". I told her which parts I thought were good, specifically the validation layer, and that only two comments were blocking: memory and the transaction scope. Instead of prescribing the fix, I asked what would happen to the database if row 40,000 of 50,000 failed, and we looked at lock duration in staging together. She proposed chunked commits with a resumable checkpoint, which was better than what I had in mind. Afterwards I changed how I review: blocking issues first and labelled, optional remarks marked as such, and for anything large a short design conversation before code.\n\n**Result.** She reworked the import in three days. Two months later she reviewed a colleague\'s batch job and raised the transaction-scope question herself, and she later wrote our team\'s page on batch processing. The labels became a team convention. What I learned is that my review was written for the code and not for the reader.',
    followUps: [
      {
        prompt: 'How do you review the code of someone more senior than you, or of a peer who tends to react defensively?',
        difficulty: 'intermediate',
        keyPoints: [
          'The same standard applies; frame comments as questions and observable consequences',
          'Assume context you may not have, and ask for it',
          'Take contested points to a conversation early instead of a long comment thread',
          'Keep blocking comments to real risks and be explicit about them',
        ],
        modelAnswer:
          'The standard does not change with seniority, but I take extra care to be precise. I write what I observe and what I think follows: this retry wraps a call that is not idempotent, so a timeout could post twice; am I missing a guard somewhere? That leaves room for context I do not have, and often there is some. If we go back and forth twice, I suggest a ten-minute call, because a comment thread is a bad place to disagree. And I only block on real risks. If a senior colleague prefers a different style from mine and it is within the team conventions, that is not my call to make in review.',
      },
      {
        prompt: 'A capable engineer on your team keeps repeating the same class of mistake despite your review feedback. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Check the feedback itself first: was the underlying principle explained, or only the instance?',
          'Have a direct, private conversation with concrete examples, and ask what gets in the way',
          'Agree a specific practice, such as a self-review checklist or pairing on the next occurrence, and follow up',
          'Look for a systemic fix: a lint rule, a test helper, a template that makes the right thing the easy thing',
          'Involve their manager only if there is no change, and tell the person first',
        ],
        modelAnswer:
          'My first assumption is that my feedback fixed the instance and did not teach the principle. So I talk to the person privately, with three concrete examples, and ask what happens on their side: often it is time pressure, or the rule was never clear. Then we agree something specific. With one colleague who kept forgetting timeouts on outbound calls, we agreed he would run a short self-review checklist before requesting review, and I would pair with him on the next integration. I also ask whether the system can carry it: in that case we added a wrapper for HTTP clients that would not compile without a timeout, which fixed it for everyone. Only if nothing changes after that would I involve his manager, and I would tell him first.',
      },
    ],
    prerequisites: ['The STAR method', 'Code review basics'],
    versions: [],
    references: [
      { title: 'Google Engineering Practices: How to write code review comments', url: 'https://google.github.io/eng-practices/review/reviewer/comments.html', kind: 'article' },
      { title: 'Google Engineering Practices: The Standard of Code Review', url: 'https://google.github.io/eng-practices/review/reviewer/standard.html', kind: 'article' },
    ],
    estimatedSeconds: 360,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-collab-003',
    tags: ['cross-team-standards', 'database-migrations', 'influence-without-authority', 'change-management'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Introducing database migration standards across teams',
    prompt:
      'Six teams at your company deploy services against PostgreSQL. Each handles schema changes its own way: some use a migration tool, some run scripts by hand, one lets the ORM alter tables at start-up. In the last quarter, two outages were caused by migrations that locked large tables during deployment. You have no authority over the other teams.\n\nHow do you introduce a common standard for database migrations? If you have done something like this, tell the story.',
    rubric: [
      { id: 'problem-evidence', text: 'Builds the case on shared evidence (the outages, their cost) and frames it as a common problem, not as other teams doing it wrong', weight: 3, level: 'must' },
      { id: 'understand-teams', text: 'Finds out how each team works today and why, before proposing anything', weight: 3, level: 'must' },
      { id: 'co-creation', text: 'Develops the standard with representatives of the teams (a working group, an RFC with a comment period) instead of publishing it', weight: 3, level: 'must' },
      { id: 'content', text: 'Describes a credible standard: versioned migrations in the repository, backward-compatible expand-and-contract changes, rules for locking operations, review and CI checks', weight: 2, level: 'must' },
      { id: 'paved-road', text: 'Makes compliance the easy path through tooling: templates, a CI linter for dangerous statements, a shared pipeline step', weight: 3, level: 'senior' },
      { id: 'incremental', text: 'Rolls out incrementally: a pilot team, warnings before enforcement, a migration path and help for teams that are far from the standard', weight: 2, level: 'senior' },
      { id: 'sponsorship', text: 'Secures sponsorship and a decision forum for the cases where consensus is not reached', weight: 2, level: 'senior' },
      { id: 'exceptions', text: 'Defines an exception process and treats objections as input that can change the standard', weight: 2, level: 'staff' },
      { id: 'measure', text: 'Measures adoption and effect (migration-related incidents, share of services on the pipeline) and keeps the standard maintained with a named owner', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Writes the standard alone and asks management to mandate it',
      'Treats teams with different practices as careless',
      'Proposes a document with no tooling and no enforcement path',
      'Has no answer for a team that refuses, other than escalation',
      'Declares success at publication without measuring adoption or incidents',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer; the sequence below is one sound way to do it.\n\nThis is a question about **influence without authority**, with a technical subject that you must also get right.\n\n**Start from the shared pain.** Two outages are a common problem with a cost. Use the postmortems, not opinions about practices.\n\n**Learn before proposing.** Each team\'s current approach has reasons: a legacy ORM, no DBA support, a release train. Talking to each team gives you the constraints the standard must survive, and it gives every team a voice before the proposal exists.\n\n**Write it together.** A small working group with one person from each interested team, a written proposal (an RFC), a comment period, and visible changes in response to comments. People support what they helped to shape.\n\n**Content of a credible standard**\n\n- Migrations are versioned files in the service repository and are applied by a tool in the pipeline, never by hand and never by the ORM at start-up in production.\n- Every change is backward compatible with the application version that is still running: expand, migrate, contract.\n- Known locking hazards have rules: set a lock timeout, create indexes concurrently, add constraints as not valid and validate them later, and backfill in batches outside the migration transaction.\n- Destructive changes go into a separate, later release.\n\n**Pave the road.** A linter in CI that flags dangerous statements, a pipeline template, and a how-to with examples make the standard cheaper to follow than to ignore. Start the linter in warning mode.\n\n**Roll out in steps.** Pilot with a willing team, fix what hurts, publish their result, then onboard the others with help. Agree a date when warnings become failures for new migrations, and an exception process.\n\n**Keep it alive.** A named owner, a metric, and a review of the standard when an incident shows a gap.',
    productionImplications:
      'Standards fail in two ways: nobody adopts them, or they are adopted on paper and bypassed under deadline pressure. Tooling is the defence against both. A CI check that blocks `CREATE INDEX` without `CONCURRENTLY` on large tables, or an `ALTER TABLE` without a lock timeout, prevents the specific outages that motivated the standard, at the moment the mistake is made. Budget for the teams furthest from the standard: the team whose ORM alters tables at start-up needs real migration work, and offering hands-on help there buys more adoption than any document. Expect to change the standard after the pilot; a first version that survives contact unchanged was probably not tested.',
    misconceptions: [
      {
        claim: 'A good standard sells itself once it is written down.',
        correction: 'Adoption is a change-management effort: evidence, participation, tooling, a pilot, and support. The document is the smallest part.',
      },
      {
        claim: 'Without authority the only lever is escalation to management.',
        correction: 'Escalation is the last lever. Shared evidence, co-authorship, lowering the cost of compliance and visible early results usually make it unnecessary.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional platform company, six product teams deployed against PostgreSQL, each with its own way of changing schemas. Within one quarter, two deployments locked large tables and caused outages of 25 and 40 minutes. I was a senior engineer on one of the six teams, with no authority over the others.\n\n**Task.** After the second postmortem I volunteered to lead a proposal for a common approach. My goal was not a document; it was no more migration outages.\n\n**Action.** I began by listening. I spent thirty minutes with one engineer from each team and asked how they migrate and what would make a standard unusable for them. That surfaced two real constraints: one team\'s legacy ORM altered tables at start-up, and another had a weekly release train. I then asked each team to name a person for a working group, and four did. We wrote a four-page RFC together: versioned migrations run by the pipeline, expand-and-contract for every change, a lock timeout on all DDL, concurrent index creation, batched backfills outside the migration. We left it open for comments for two weeks and changed three points because of them, including a documented exception path. In parallel a colleague and I built the paved road: a pipeline template and a CI linter for the dangerous statements, initially only warning. My own team piloted it for three weeks and I published what had hurt. I asked our director of engineering for two things only: to sponsor the RFC in the architecture forum, and to agree a date after which the linter would fail builds for new migrations. For the ORM team I paired with them for a week to move to explicit migrations.\n\n**Result.** Within four months, five of six teams were on the pipeline, and the sixth had an agreed exception with a deadline. In the following three quarters there was no migration-related outage, and the linter stopped 14 risky statements before merge. What I would do differently: I underestimated the ORM team\'s effort and should have offered help in the RFC itself, not after they pushed back.',
    followUps: [
      {
        prompt: 'One team lead says: "We have never had a migration outage. This slows us down for no benefit." How do you respond?',
        difficulty: 'advanced',
        keyPoints: [
          'Takes the objection seriously and looks for what is true in it',
          'Asks what specifically would slow them down and checks whether the standard can be made cheaper there',
          'Uses evidence relevant to them: their table sizes and growth, near misses, the shared cost of other teams\' outages',
          'Offers a low-cost entry, such as the linter in warning mode, and an exception with a review date if justified',
          'Escalates to the agreed forum only if a real conflict remains, and openly',
        ],
        modelAnswer:
          'I would start by assuming he may be partly right. I ask what exactly would slow them down. If it is the extra release for a contract step, that is a real cost and I want to know whether our rule is too strict for small tables. Then I look at his context with him: how large his biggest tables are and how fast they grow, because the two teams that had outages had no problems either until their tables crossed a certain size. I would offer the cheapest first step, the linter in warning mode on their repository for a month, and see what it flags. If it flags nothing, they have lost nothing and I have learned that their practice is fine. If the standard really does not fit them, there is an exception path with a review date. I would only take it to the architecture forum if we still disagreed after that, and I would tell him that I am doing so.',
      },
      {
        prompt: 'Six months on, the standard exists, but two serious migration incidents happened anyway. What do you examine and what do you change?',
        difficulty: 'expert',
        keyPoints: [
          'Runs blameless postmortems to learn whether the standard was followed, bypassed, or silent on the case',
          'Distinguishes a gap in the rules, a gap in the tooling (the linter missed it), and an adoption gap (exception, manual change)',
          'Updates the standard and the tooling from the findings, and communicates the change',
          'Looks at incentives: why bypassing was easier, and whether emergency procedures are a loophole',
          'Reviews the metrics chosen; adoption figures alone did not predict the outcome',
        ],
        modelAnswer:
          'I would treat it as information about the standard, not as people failing to comply. For each incident the postmortem has to answer one question: was the standard followed, bypassed, or silent? If it was followed and the outage still happened, the rules have a gap, perhaps a locking case we did not know, and I change the standard and add a linter rule. If the linter should have caught it and did not, that is a tooling defect. If it was bypassed, I want to know why bypassing was easier: a hotfix path that skips the pipeline, or an exception nobody reviewed. That usually means the emergency procedure needs the same guardrails in a faster form. I would also revisit how I measured success. Counting teams on the pipeline told me about adoption, not about risk, so I would add a measure such as migrations executed outside the pipeline. Then I publish what changed and why, because a standard that visibly learns from incidents keeps its credibility.',
      },
    ],
    prerequisites: ['Expand-and-contract schema changes', 'PostgreSQL locking during DDL', 'The STAR method'],
    versions: [],
    references: [
      { title: 'Martin Fowler and Pramod Sadalage: Evolutionary Database Design', url: 'https://martinfowler.com/articles/evodb.html', kind: 'article' },
      { title: 'The Staff Engineer\'s Path (Tanya Reilly)', kind: 'book', locator: 'Chapter 8, Good Influence at Scale' },
      { title: 'Staff Engineer: Leadership beyond the management track (Will Larson)', kind: 'book', locator: 'Operating at Staff: Manage technical quality' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'leadership-collab-004',
    tags: ['design-docs', 'rfc', 'communicating-trade-offs', 'cross-team-dependencies'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Writing a proposal that three teams must agree to',
    prompt:
      'Your team needs to change the schema of an event that three other teams consume. You are writing a short design proposal to get their agreement before work starts.\n\nWhich practices make it more likely that the proposal leads to a timely, well-informed decision? Select all that apply.',
    options: [
      {
        id: 'problem-first',
        text: 'State the problem, the constraints and what is out of scope before describing the proposed change.',
        rationale:
          'Correct. Readers who agree on the problem can evaluate the solution; readers who do not will argue about the solution while actually disagreeing about the problem.',
      },
      {
        id: 'alternatives',
        text: 'Describe the alternatives you considered, including leaving things as they are, and why you did not choose them.',
        rationale:
          'Correct. It shows the proposal was not the first idea, anticipates "why not just...?" comments, and lets reviewers challenge the comparison rather than repeat it.',
      },
      {
        id: 'decider-deadline',
        text: 'Name who makes the final decision, whose input is needed, and the date by which comments are due.',
        rationale:
          'Correct. Without a decision owner and a deadline, proposals drift: comments trickle in for weeks and nobody knows when the discussion is over.',
      },
      {
        id: 'consumer-impact',
        text: 'Spell out for each consuming team what it must change, by when, and how long the old format stays available.',
        rationale:
          'Correct. Consumers care most about their own cost and timing. Making it explicit invites precise objections and makes the migration plan reviewable.',
      },
      {
        id: 'no-recommendation',
        text: 'Leave out your own recommendation, so that reviewers are not biased and the best option can emerge from the comments.',
        rationale:
          'A proposal without a recommendation gives reviewers nothing concrete to react to and usually stalls. State a recommendation and the reasons, and stay open to changing it.',
      },
      {
        id: 'after-implementation',
        text: 'Circulate it only once the implementation is far enough along to prove that the approach works.',
        rationale:
          'That turns a proposal into an announcement. Consumers who find a problem late face sunk cost on your side, and their legitimate concerns become conflicts.',
      },
      {
        id: 'hide-risks',
        text: 'Keep risks and open questions out of the written proposal and discuss them in meetings, so the document looks settled.',
        rationale:
          'Hidden risks surface later, at a higher cost and with less trust. Listing open questions invites the people who can answer them.',
      },
    ],
    answer: ['problem-first', 'alternatives', 'decider-deadline', 'consumer-impact'],
    explanation:
      'A design proposal is a decision tool. Its job is to get the right people to a decision quickly, with the important information in front of them.\n\nWhat helps:\n\n- **Problem before solution.** Agreement on the problem and constraints is the foundation. Many review threads are really disagreements about the problem.\n- **Alternatives, including doing nothing.** They show the reasoning and focus the discussion on the comparison.\n- **Decision mechanics.** Who decides, who is consulted, when comments close. A clear end date is the single most effective way to prevent a proposal from drifting.\n- **Impact on each consumer.** For a shared event, a migration plan with a period during which both formats are produced is usually what makes agreement possible.\n\nWhat hurts:\n\n- **No recommendation.** Reviewers respond better to a concrete position they can challenge than to an open menu.\n- **Proposal after the fact.** Once code is written, objections feel like attacks on work done.\n- **Hidden risks.** Open questions in the document attract the expertise that can resolve them; hidden ones surface in production.',
    productionImplications:
      'Changes to shared contracts, such as event schemas and APIs, are where cross-team proposals matter most, because a breaking change can stop consumers. A written proposal with an explicit compatibility plan (both versions produced during a migration window, consumers moving on their own schedule, a removal date agreed in advance) prevents most incidents in this category. Keep proposals short; a two-page document that is read beats a fifteen-page document that is skimmed.',
    misconceptions: [
      {
        claim: 'Presenting a recommendation in a proposal is pushy and discourages honest feedback.',
        correction:
          'A clear recommendation, with reasons and an explicit invitation to challenge it, gives reviewers something concrete and speeds up the decision.',
      },
      {
        claim: 'A proposal is finished when everyone has had a chance to comment.',
        correction: 'It is finished when a named owner has made a decision and recorded it. Comments without a decision point can continue indefinitely.',
      },
    ],
    modelAnswer:
      'The first four help. I would open with the problem, constraints and scope, then the alternatives including doing nothing, then the decision mechanics: who decides, whose input we need and when comments close. For a shared event the most important section is what each consumer has to change, by when, and how long we keep producing the old format. The other three hurt: leaving out my recommendation stalls the discussion, circulating it after building makes it an announcement, and hiding risks just moves the argument to later, when it is more expensive.',
    followUps: [
      {
        prompt: 'The comment period closes, and one consuming team has not responded at all. What do you do before deciding?',
        difficulty: 'intermediate',
        keyPoints: [
          'Contacts the team directly, ideally a named person, instead of treating silence as consent',
          'Summarises the specific impact on them in two or three sentences',
          'Offers a short extension or a meeting if needed, with a firm new date',
          'Records the outreach and proceeds, making sure the migration plan protects them if they remain silent',
        ],
      },
    ],
    prerequisites: ['Design documents', 'Schema evolution basics'],
    versions: [],
    references: [
      { title: 'The Staff Engineer\'s Path (Tanya Reilly)', kind: 'book', locator: 'Chapter 5, Leading Big Projects' },
      { title: 'Michael Nygard: Documenting Architecture Decisions', url: 'https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions', kind: 'article' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'leadership-collab-005',
    tags: ['ambiguity', 'problem-framing', 'requirements', 'discovery'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'Turning a vague request into a plan',
    prompt:
      'Tell me about a time you were given a problem that was poorly defined: no clear requirements, unclear success criteria, or several stakeholders who wanted different things. How did you create enough clarity to make progress, and what was the outcome?',
    rubric: [
      { id: 'goal', text: 'Worked out the underlying goal and the decision or outcome the work had to enable, not only the requested feature', weight: 3, level: 'must' },
      { id: 'stakeholders', text: 'Identified the stakeholders and talked to them, surfacing where their goals conflicted', weight: 2, level: 'must' },
      { id: 'success-criteria', text: 'Defined success criteria or a definition of done and got agreement on them', weight: 3, level: 'must' },
      { id: 'start-small', text: 'Made progress before everything was known: a prototype, a thin first slice, a spike to retire the biggest uncertainty', weight: 2, level: 'must' },
      { id: 'write-down', text: 'Wrote down assumptions and open questions and shared them, so that misunderstandings surfaced early', weight: 2, level: 'senior' },
      { id: 'scope-decisions', text: 'Made explicit scope decisions, including what was deliberately left out, with the right person deciding', weight: 2, level: 'senior' },
      { id: 'adapt', text: 'Adjusted the plan as new information arrived, and communicated the changes', weight: 1, level: 'senior' },
      { id: 'leave-behind', text: 'Left behind something that reduced ambiguity for others, such as a problem statement, a glossary or a decision record', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Waited for someone else to provide complete requirements',
      'Started building immediately on their own interpretation without checking it',
      'Blames stakeholders for not knowing what they wanted',
      'Cannot say how they knew the result was successful',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer.\n\nAmbiguity is the normal condition of senior work: the more senior the role, the less defined the problems handed to you. Interviewers want to see that you neither freeze nor charge ahead on assumptions.\n\nA sequence that works:\n\n1. **Find the goal behind the request.** "Build a dashboard" may mean "the operations lead cannot tell on Monday morning whether last week\'s settlements went wrong". The goal determines what good looks like.\n2. **Map the stakeholders and their interests.** Conflicts between them are information; surface them rather than resolving them silently in code.\n3. **Write a one-page problem statement.** Goal, users, success criteria, constraints, assumptions, open questions, out of scope. Share it; the corrections people make are the requirements.\n4. **Retire the biggest uncertainty first.** A prototype shown to users, a spike against the riskiest integration, or a thin slice in production.\n5. **Make scope decisions explicit.** Who decided what is out, and when it will be revisited.\n\nThe strongest stories end with a measurable outcome against the success criteria that were agreed.',
    productionImplications:
      'Projects that start without agreed success criteria tend to end without them: the team ships, stakeholders are unsatisfied, and nobody can say whether it worked. A one-page problem statement is cheap insurance. Where requirements are uncertain, prefer reversible, incremental delivery so that learning happens with real users before the expensive parts are built.',
    misconceptions: [
      {
        claim: 'Ambiguous requirements are a failure of product management that engineers should push back on.',
        correction:
          'Some ambiguity is inherent, especially in new problems. Reducing it is shared work, and senior engineers are expected to lead much of it.',
      },
      {
        claim: 'The way to handle ambiguity is to gather all requirements before starting.',
        correction: 'Many questions are only answered by building and showing something. Start with the step that removes the most uncertainty.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional logistics company, my director asked me to "sort out the carrier invoice problem". Finance said carriers overcharged us, operations said our shipment data was wrong, and nobody had defined what sorted out meant.\n\n**Task.** I was a senior engineer with two weeks to come back with a plan.\n\n**Action.** I spent the first days interviewing the finance analyst who checked invoices by hand, two operations leads and a carrier account manager. The underlying goal turned out to be that finance wanted to dispute overcharges within the carriers\' 30-day window, and today they found them too late. I wrote a one-page problem statement: goal, users, a success criterion of flagging at least 80 percent of disputed amounts within five days of the invoice, and what was out of scope, notably correcting operations data. I listed my assumptions, and two were wrong, which the analyst corrected in comments. Then, instead of designing the full system, I spent a week matching one month of invoices for our largest carrier against shipment records with a script. That showed most of the discrepancies came from three surcharge types, which defined the first version.\n\n**Result.** The first slice, covering two carriers and three surcharge rules, went live in five weeks and flagged 86 percent of the amounts finance later disputed in its first month. The problem statement became the template my team still uses for new requests.',
    followUps: [
      {
        prompt: 'Two stakeholders give you contradictory requirements and both say theirs is essential. How do you resolve it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Understands the goal behind each requirement; often both goals can be met differently',
          'Brings them together with the conflict stated neutrally and in writing',
          'If a real trade-off remains, identifies who owns the decision, often a shared manager or the product owner',
          'Does not resolve it silently in code by choosing one side',
        ],
        modelAnswer:
          'I start by asking each of them why, because contradictions are often between solutions, not goals. If finance wants every invoice blocked until checked and operations wants none blocked, the goals may be recovering overcharges and paying carriers on time, which a dispute-after-payment process can serve together. If the trade-off is real, I write it down neutrally, both options and their consequences, and get both in a room. If they still disagree, the decision belongs to whoever owns both outcomes, and I ask that person to decide. What I avoid is picking a side quietly in the implementation.',
      },
      {
        prompt: 'Halfway through, the original sponsor leaves and the new one questions whether the project is needed. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Meets the new sponsor early to understand their priorities',
          'Presents the problem, the agreed success criteria and the evidence so far, briefly',
          'Is open to the project being stopped or reshaped if priorities have genuinely changed',
          'Asks for an explicit decision rather than letting the project drift',
        ],
        modelAnswer:
          'I would ask for half an hour with the new sponsor in the first week, mainly to listen to what they care about. Then I would show the one-page problem statement, the success criteria we had agreed and what the first results showed. If the project still serves their goals, I ask them to confirm it explicitly so the team is not working under a question mark. If their priorities differ, I would rather reshape it or stop it cleanly than continue unsponsored, and I would document what we learned so it is not lost.',
      },
    ],
    prerequisites: ['The STAR method', 'Stakeholder management'],
    versions: [],
    references: [
      { title: 'The Staff Engineer\'s Path (Tanya Reilly)', kind: 'book', locator: 'Chapter 5, Leading Big Projects' },
      { title: 'Getting to Yes (Roger Fisher and William Ury)', kind: 'book', locator: 'Chapter 3, Focus on Interests, Not Positions' },
    ],
    estimatedSeconds: 360,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references'],
      limitations:
        'Behavioural guidance read for balance, not verified fact. Getting to Yes and Staff Engineer\'s Path chapter titles were confirmed through publisher or retailer listings; neither book was read. Reilly chapter 4 is placed by order only.',
      fingerprint: '19f6b47effb9e6af',
    },
  },
  {
    id: 'leadership-collab-006',
    tags: ['cross-team-dependencies', 'influence-without-authority', 'escalation', 'delivery-risk'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'When another team keeps postponing work you depend on',
    prompt:
      'Tell me about a time your team\'s delivery depended on another team that did not prioritise the work you needed. What did you do, how did you handle the relationship, and how did it end?',
    rubric: [
      { id: 'their-view', text: 'Understood the other team\'s priorities and constraints and why the request ranked low for them', weight: 3, level: 'must' },
      { id: 'early', text: 'Identified the dependency and its risk early, and made the need specific: what, by when, and what happens if it is late', weight: 2, level: 'must' },
      { id: 'reduce-ask', text: 'Reduced the cost of the ask: a smaller interface, contributing the change themselves, providing tests or a design', weight: 3, level: 'must' },
      { id: 'alternatives', text: 'Prepared alternatives that removed or decoupled the dependency, such as a temporary workaround or resequencing', weight: 2, level: 'senior' },
      { id: 'escalation', text: 'Escalated transparently and as a prioritisation question for a shared manager, together with the other team, not as a complaint', weight: 2, level: 'senior' },
      { id: 'relationship', text: 'Kept the relationship constructive and gave credit to the other team', weight: 2, level: 'must' },
      { id: 'systemic', text: 'Improved how dependencies are surfaced and planned across teams afterwards', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Describes the other team as lazy or incompetent',
      'Escalated immediately or behind the other team\'s back',
      'Waited passively and then blamed the other team for the delay',
      'Changed the other team\'s code without agreement',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer.\n\nCross-team dependencies are among the most common causes of late delivery, and among the clearest tests of influence without authority. The other team is not obliged to share your priorities; your job is to make the request easy to accept and the trade-off visible to whoever can decide.\n\nWhat strong answers include:\n\n- **Understanding their side.** Their roadmap, their incidents, their capacity. A request that ranks low for good reasons calls for a different approach than one that was simply not understood.\n- **Specific need, early.** "We need an endpoint returning X with latency under Y by date Z, otherwise the launch slips by N weeks" can be prioritised; "we need help with the API" cannot.\n- **Lowering the cost.** Offering to write the change under their review (an internal open-source model), providing the design and tests, or narrowing the request to the minimum.\n- **Decoupling.** A temporary workaround, a feature flag, or resequencing your own work so that the dependency moves later.\n- **Escalation as a joint question.** If priorities truly conflict, both leads take the trade-off to the manager who owns both priorities, together. That is not a failure; it is the system working.',
    productionImplications:
      'Dependencies that are discovered late are the expensive ones. Surface them at planning time, with a named contact on each side and a date, and review them weekly while open. Contributions to another team\'s codebase need their review and their ownership afterwards; a change they do not understand becomes their incident later. Temporary workarounds need an owner and a removal date, or they become permanent.',
    misconceptions: [
      {
        claim: 'Escalating a dependency to management damages the relationship with the other team.',
        correction:
          'Escalating together, as a prioritisation question, is normal and often welcomed. Escalating around the other team, as a complaint, is what damages trust.',
      },
      {
        claim: 'If another team is blocking you, the fastest fix is to make the change in their code yourself.',
        correction:
          'Contributing can be the best option, but only with their agreement and review, because they will own and operate the change.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional retailer my team was building split payments for checkout, and we needed the payments platform team to expose partial captures in their API. Three weeks before our planned start, the item was still in their backlog with no date.\n\n**Task.** As tech lead I owned our delivery plan, and the dependency was the biggest risk in it.\n\n**Action.** I first met their lead to understand why. They were in the middle of a processor migration with a regulatory date, and our request looked like a large, vague change. So I made it smaller and specific: I wrote a two-page design for the single endpoint we needed, with the exact contract and test cases, and offered that one of our engineers implement it under their review. Their lead liked it but worried about their review capacity, so we agreed on a one-hour weekly review slot. In parallel, I resequenced our work so that the UI and our own ledger changes came first, behind a flag, which moved our need date back four weeks. When it became clear that even the review slot would slip during their migration cut-over, the two of us went together to the director who owned both roadmaps, with a one-paragraph summary of the trade-off. She decided to move one of their engineers to pair with ours for two weeks.\n\n**Result.** The endpoint shipped five weeks later, built by our engineer and owned by their team, and our feature launched two weeks later than the original plan instead of the two months it would otherwise have slipped. At the next planning cycle, both teams started listing cross-team dependencies with dates, which our director later made standard for her area.',
    followUps: [
      {
        prompt: 'The other team accepts your engineer\'s contribution, and three months later it causes an incident in their service. How do you handle that?',
        difficulty: 'advanced',
        keyPoints: [
          'Engages immediately and supports the incident response, without defensiveness',
          'Participates in a blameless review focused on the system, including how the review and testing missed it',
          'Clarifies ownership: the owning team runs the service, the contributors help with the fix',
          'Uses the lessons to improve the contribution model, such as operational readiness checks',
        ],
        modelAnswer:
          'First I would offer help straight away: our engineer knows the code and should be available to their on-call. Then I would make sure the review is blameless and about the system: what the tests covered, what the review looked at and what monitoring missed, rather than whose engineer wrote it. Ownership stays with their team, because they run the service, but we would share the fix. And I would suggest we add something to the contribution model, such as an operational readiness checklist and a walkthrough of alerts before merge, so that future contributions come with runbook knowledge, not only code.',
      },
      {
        prompt: 'Your manager suggests building your own version of the capability so you no longer depend on the other team. When is that right, and when is it wrong?',
        difficulty: 'expert',
        keyPoints: [
          'Right when the capability is genuinely specific to your domain, or the platform will not support your needs in a reasonable time',
          'Wrong when it duplicates a capability that should have one owner, especially for money movement or compliance',
          'Considers the long-term costs: maintenance, divergent behaviour, two systems to secure and audit',
          'A temporary local solution with an agreed migration back can be a middle path',
        ],
        modelAnswer:
          'It is right when the need is really ours, specific to our domain, or when the platform genuinely cannot support it in a time that matters, and the cost of duplicating it is small. It is wrong for capabilities that should have one owner, like moving money or anything audited, because two implementations will drift, and we would then have two systems to secure, reconcile and explain to auditors. In this case it would have been wrong. Where I have accepted it, I made it explicitly temporary: a thin local implementation behind the same interface the platform would offer, with an agreed date to move back.',
      },
    ],
    prerequisites: ['The STAR method', 'Cross-team planning'],
    versions: [],
    references: [
      { title: 'The Staff Engineer\'s Path (Tanya Reilly)', kind: 'book', locator: 'Chapter 6, Why Have We Stopped?' },
      { title: 'Getting to Yes (Roger Fisher and William Ury)', kind: 'book', locator: 'Chapter 4, Invent Options for Mutual Gain' },
    ],
    estimatedSeconds: 420,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references'],
      limitations:
        'Behavioural guidance read for balance, not verified fact. Chapter titles of Reilly (ch. 6) and Getting to Yes (ch. 4) were confirmed through listings; the books were not read, so how closely they support each point was not checked.',
      fingerprint: 'c9601e13d6015d3e',
    },
  },
  {
    id: 'leadership-collab-007',
    tags: ['communicating-trade-offs', 'non-technical-stakeholders', 'risk-communication'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'Explaining a technical trade-off to a non-technical decision maker',
    prompt:
      'Tell me about a time you had to explain a technical trade-off to someone without a technical background who had to make the decision, for example an executive, a finance lead or a compliance officer. How did you explain it, and what did they decide?',
    rubric: [
      { id: 'their-terms', text: 'Translated the trade-off into the decision maker\'s terms: money, customers, risk, time, regulatory exposure', weight: 3, level: 'must' },
      { id: 'options', text: 'Presented a small number of clear options with their consequences, and a recommendation', weight: 3, level: 'must' },
      { id: 'uncertainty', text: 'Communicated uncertainty honestly, with ranges or likelihoods, instead of false precision or vague warnings', weight: 2, level: 'must' },
      { id: 'preparation', text: 'Prepared: knew the audience, what they cared about, and kept the explanation short, with detail available on request', weight: 2, level: 'senior' },
      { id: 'check-understanding', text: 'Checked understanding, for example by asking them to restate the trade-off or by inviting questions', weight: 1, level: 'senior' },
      { id: 'respect-decision', text: 'Respected their decision rights and supported the outcome, even if different from the recommendation', weight: 2, level: 'senior' },
      { id: 'record', text: 'Recorded the decision and the accepted risks in writing', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Explains using jargon, or describes the audience as unable to understand',
      'Presents options without a recommendation, or with only one acceptable option',
      'Uses fear or exaggeration to steer the decision',
      'Cannot say what the decision maker valued',
    ],
    explanation:
      'The rubric describes signals, not a single correct answer.\n\nSenior engineers increasingly influence decisions made by people who cannot evaluate technical arguments directly. The skill is translation without distortion.\n\n- **Start from what they decide about.** An executive decides about money, customers, risk and time. "Eventual consistency" becomes "a customer may see an old balance for up to a minute after a transfer; here is what that means for support calls".\n- **Few options, with consequences.** Two or three, each with cost, time, risk and what the customer experiences. Then a recommendation, clearly labelled as yours.\n- **Honest uncertainty.** "About one incident a year of this kind, each costing roughly a day of reconciliation" is more useful than "it is risky" or a falsely precise number.\n- **Short, with depth on request.** One page or five minutes; supporting detail in an appendix.\n- **They decide.** The decision maker may weigh things you do not see, such as commercial commitments. Record the decision and any accepted risk.',
    productionImplications:
      'Many production risks persist because they were explained in engineering terms to people who controlled the budget. A risk stated as "probability, impact in money or customers, and cost to reduce" competes fairly with features. Written decision records that include accepted risks also protect the team: when the risk materialises, the conversation is about whether to revisit the decision, not about blame.',
    misconceptions: [
      {
        claim: 'Simplifying for a non-technical audience means leaving out the uncertainty.',
        correction:
          'Uncertainty is often the most decision-relevant part. It can be expressed simply, as ranges, likelihoods or comparisons, without technical detail.',
      },
      {
        claim: 'If the decision maker chooses against the engineering recommendation, the explanation failed.',
        correction: 'They may weigh legitimate factors you do not. The explanation succeeded if they decided knowing the consequences.',
      },
    ],
    modelAnswer:
      '**Situation.** At a fictional online lender, our loan servicing database ran in a single region. Making it multi-region would take a quarter and roughly double the database cost, and the head of operations, who owned the budget, had to decide.\n\n**Task.** I was the senior engineer asked to explain the trade-off.\n\n**Action.** I asked her beforehand what worried her most; it was missed repayment collections and regulator reporting. So I described the options in those terms. Option one: stay as we are. A full region outage is rare, our provider\'s history suggested perhaps once in several years, but we would be down for roughly four to eight hours, collections would be delayed by a day, and we would have to notify the regulator. Option two: a warm standby in a second region, about half the cost increase, recovery within an hour, with a few minutes of recent changes that might need manual reconciliation. Option three: full multi-region, near-zero downtime, the full cost and a quarter of work. I recommended option two and said why: it removed most of the regulatory exposure for half the cost. I put this on one page, with a short appendix for her technical advisor, and asked her at the end to tell me back which risk she would be accepting with each option.\n\n**Result.** She chose option two but asked us to add a quarterly failover test, which I had not proposed and which was a good call. We wrote the decision and the residual risk into our risk register. Eight months later a failover test found a misconfigured replica, which is exactly what the test was for.',
    followUps: [
      {
        prompt: 'The decision maker asks you for a single number: "How likely is it, exactly?" You do not know. How do you answer?',
        difficulty: 'intermediate',
        keyPoints: [
          'Does not invent false precision, and does not refuse to answer',
          'Gives a range or an order of magnitude with its basis, such as historical data or industry experience',
          'Explains what drives the uncertainty and what would narrow it',
          'Focuses on whether the decision changes across the plausible range',
        ],
        modelAnswer:
          'I would say honestly that I cannot give an exact figure, and then give the best range I can defend: based on the provider\'s published incidents, something like once in three to ten years. Then I would point out what matters for the decision: at the low end of that range the standby is still worth it because of the regulatory consequence, and at the high end it is clearly worth it. When the decision is the same across the range, the exact number does not matter much. If it did change the decision, I would suggest what we could do to narrow it.',
      },
      {
        prompt: 'An executive overrules your recommendation in a way you believe creates a serious risk to customers. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Checks that the risk was understood, restating it once concretely and in writing',
          'Distinguishes a legitimate risk acceptance by the accountable owner from a decision outside their authority or against regulation',
          'Records the decision and the accepted risk, and adds what mitigations are possible',
          'Escalates through proper channels, such as risk or compliance, only if the decision exceeds the executive\'s authority or legal limits',
        ],
        modelAnswer:
          'First I make sure the risk was truly understood. I restate it once, in writing and concretely: if this happens, this many customers are affected in this way. If they still decide against my recommendation, and the risk is theirs to accept, I respect that, record the decision and the accepted risk, and add whatever mitigation I can within the chosen path, such as monitoring or a manual fallback. If I believe the decision goes beyond what they can accept, for example a breach of a regulatory obligation, then it is no longer a disagreement about trade-offs, and I would raise it with the risk or compliance function, and tell the executive that I am doing so.',
      },
    ],
    prerequisites: ['The STAR method', 'Risk assessment'],
    versions: [],
    references: [
      { title: 'Site Reliability Engineering (Google): Embracing Risk', url: 'https://sre.google/sre-book/embracing-risk/', kind: 'book' },
    ],
    estimatedSeconds: 360,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references'],
      limitations:
        'Behavioural guidance read for balance, not verified fact. The SRE book chapter Embracing Risk was read for the cost-of-reliability and error-budget framing. The Reilly chapter 3 reference was removed because it was not shown to support the item.',
      fingerprint: 'd4cb35e5b0026fe4',
    },
  },
])
