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
      '**Situation.** At a fictional consumer lender, Harbourline, product wanted a new repayment-holiday feature live by 1 March. My estimate with the full scope, which included recalculating schedules for existing loans, was mid-April. The product manager felt engineering was being cautious again.\n\n**Task.** I was the tech lead. The date was her call, but the correctness of the schedules was mine, and I needed her to decide with a clear view of the risk.\n\n**Action.** Before arguing I asked why 1 March. It turned out the date came from a commitment to a regulator about *offering* the holiday to new applicants, not about existing loans. That changed the problem. I broke the scope into four parts with effort and risk for each, and showed that recalculating existing loans was 60 percent of the effort and nearly all of the risk, because it needed a reconciled migration. I sent her a one-page note with three options: everything in mid-April; new applications on 1 March and existing loans in a second release on 15 April; or everything on 1 March without the reconciliation run, which I wrote that I could not recommend and why. We met, and she chose the second option. She also asked whether support could handle requests from existing customers manually for six weeks, which I had not thought of, and we checked that with operations together.\n\n**Result.** We shipped the first phase on 27 February and the second on 17 April, two days late, which I flagged a week ahead. No schedule corrections were needed. What I took from it: I had spent a week being annoyed about a date before asking where it came from. Since then, a new deadline gets that question on day one, and she and I agreed to split scope into "date-bound" and "follow-up" at kick-off.',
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
    review: { status: 'draft', method: 'reasoning', on: '2026-12-06' },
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
      '**Situation.** A mid-level engineer, whom I will call Dara, joined my team at a fictional company, Quillstone. Her first large pull request added a batch import to our payments service. It worked, but it loaded whole files into memory and wrapped the entire import in one transaction.\n\n**Task.** As the senior engineer on the team I reviewed it, and I wanted her to become someone who could own that part of the system.\n\n**Action.** My first attempt was poor. I left twenty-three comments in one evening, all correct and all at the same volume. The next day she had fixed the small ones and not touched the two that mattered, and she was noticeably quiet. So I asked her for half an hour, and began by saying that my review had been hard to use and asking how it had come across. She said it read as "everything is wrong". I told her which parts I thought were good, specifically the validation layer, and that only two comments were blocking: memory and the transaction scope. Instead of prescribing the fix, I asked what would happen to the database if row 40,000 of 50,000 failed, and we looked at lock duration in staging together. She proposed chunked commits with a resumable checkpoint, which was better than what I had in mind. Afterwards I changed how I review: blocking issues first and labelled, optional remarks marked as such, and for anything large a short design conversation before code.\n\n**Result.** She reworked the import in three days. Two months later she reviewed a colleague\'s batch job and raised the transaction-scope question herself, and she later wrote our team\'s page on batch processing. The labels became a team convention. What I learned is that my review was written for the code and not for the reader.',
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
    review: { status: 'draft', method: 'reasoning', on: '2026-12-06' },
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
      '**Situation.** At a fictional platform company, Brightpay, six product teams deployed against PostgreSQL, each with its own way of changing schemas. Within one quarter, two deployments locked large tables and caused outages of 25 and 40 minutes. I was a senior engineer on one of the six teams, with no authority over the others.\n\n**Task.** After the second postmortem I volunteered to lead a proposal for a common approach. My goal was not a document; it was no more migration outages.\n\n**Action.** I began by listening. I spent thirty minutes with one engineer from each team and asked how they migrate and what would make a standard unusable for them. That surfaced two real constraints: one team\'s legacy ORM altered tables at start-up, and another had a weekly release train. I then asked each team to name a person for a working group, and four did. We wrote a four-page RFC together: versioned migrations run by the pipeline, expand-and-contract for every change, a lock timeout on all DDL, concurrent index creation, batched backfills outside the migration. We left it open for comments for two weeks and changed three points because of them, including a documented exception path. In parallel a colleague and I built the paved road: a pipeline template and a CI linter for the dangerous statements, initially only warning. My own team piloted it for three weeks and I published what had hurt. I asked our director of engineering for two things only: to sponsor the RFC in the architecture forum, and to agree a date after which the linter would fail builds for new migrations. For the ORM team I paired with them for a week to move to explicit migrations.\n\n**Result.** Within four months, five of six teams were on the pipeline, and the sixth had an agreed exception with a deadline. In the following three quarters there was no migration-related outage, and the linter stopped 14 risky statements before merge. What I would do differently: I underestimated the ORM team\'s effort and should have offered help in the RFC itself, not after they pushed back.',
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
    review: { status: 'draft', method: 'reasoning', on: '2026-12-06' },
  },
])
