import { defineLessons } from '../define'

/**
 * Part 4.1 lesson for refactoring and code review. The Python in the worked example was run
 * with Python 3.11 on 2026-12-07 and the printed values are the real ones.
 */
export default defineLessons([
  {
    id: 'engineering-refactoring-and-code-review',
    title: 'Refactoring safely, and reviewing changes',
    objectives: [
      { concept: 'refactoring-and-technical-debt', objective: 'refactor-define' },
      { concept: 'refactoring-and-technical-debt', objective: 'refactor-safely' },
      { concept: 'code-review', objective: 'review-purpose' },
      { concept: 'code-review', objective: 'review-feedback' },
    ],
    level: 2,
    prerequisites: ['regression-tests'],
    minutes: 35,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['regression-tests'],
      },
      {
        id: 'what-refactoring-is',
        type: 'explanation',
        title: 'Refactoring: same behaviour, better structure',
        depths: {
          refresher: [
            '- **Refactoring** changes the internal structure of code without changing its observable behaviour, as a series of small steps, each checked.',
            '- It is not a bug fix, a new feature, a performance change that alters behaviour, or a rewrite. Keep those in separate changes.',
            '- Safety comes from **tests that pin the current behaviour** and from small steps, so a failure points at the last step.',
            '- With no tests, write **characterization tests** first: they record what the code does today, even when that looks wrong.',
            '- Refactor for a reason: a **smell** (long method, duplicated knowledge, shotgun surgery, a class that changes for many reasons) that makes the next change harder.',
          ].join('\n'),
          foundational: [
            'Code is read and changed far more often than it is written, so its structure matters. **Refactoring** is the discipline of improving that structure without changing what the program does. Martin Fowler defines it as a change to the internal structure of software to make it easier to understand and cheaper to modify, without changing its observable behaviour. In practice it is a series of small transformations: extract a method, rename, move a function, introduce a parameter object, replace a conditional with polymorphism.',
            '',
            'The phrase "without changing behaviour" is what makes it different from other work. If a change fixes a bug, adds a feature, or alters rounding, it is not a refactoring even when it also makes the code cleaner. Mixing the two kinds makes reviews harder, makes regressions harder to find, and makes reverting one without the other impossible.',
            '',
            'To know that behaviour did not change, you need a check. Existing automated tests are the best one. When there are none, the first step is to write **characterization tests**: call the code with a spread of inputs and assert on whatever it returns today, including results that look like bugs. They do not say the behaviour is right; they say it has not changed. Then go in small steps, running the tests after each, and keep every intermediate state releasable.',
            '',
            'Refactor when there is a reason. Typical **smells** are a long method that does several things, the same knowledge repeated in several places, one change that forces edits in many classes (shotgun surgery), or a class that is changed for unrelated reasons. Unpaid structural problems are one form of **technical debt**: a trade of speed now for cost later, whose interest is slower changes. Refactoring is how some of that debt is repaid, and it is worth doing where it slows the work being done anyway.',
            '',
            '**Common misconceptions.** Refactoring is not rewriting code that looks bad: a rewrite replaces, a refactoring transforms in checked steps. It is not "fix the bugs I notice while I am in there": do that as a separate change, with a test written first. And it does not need a dedicated project: small refactorings done alongside feature work, in their own commits, keep code healthy with little risk.',
          ].join('\n'),
          production: [
            '- **Separate commits.** One commit for the restructuring, another for the behaviour change. Review is quick and `git bisect` stays useful.',
            '- **Seams for untested code.** Where tests are impossible, make the smallest safe change that creates a seam (an extracted function, an injected dependency), pin behaviour through it, then continue.',
            '- **Large migrations** are done as many small releasable steps, such as branch by abstraction or the strangler pattern, never as a long-lived branch.',
            '- **Make debt visible.** Describe the cost in terms the business sees (incident count, lead time) when asking for time to repay it.',
          ].join('\n'),
        },
        simplifications: [
          'The catalogue of refactorings and smells is reduced to a few common ones; tool-assisted refactoring in IDEs is not discussed.',
          'Technical debt is mentioned as context; its classification and payback arithmetic are covered by the registry concept and its primers.',
        ],
      },
      {
        id: 'refactor-untested-function',
        type: 'worked-example',
        title: 'Worked example: extracting two rules from an untested price function',
        problem:
          'A function computes an order price with a bulk discount and a member discount. It has no tests, and a new discount is due next week. Restructure it so that each rule can change independently, without changing any result.',
        assumptions: [
          'Python 3.11.',
          'The function is called from several places, so every result must stay the same, including for inputs that look invalid.',
        ],
        steps: [
          {
            text: 'Write characterization tests. Call `price(qty, unit, member)` with the cases `(1, 10.0, False)`, `(10, 10.0, False)`, `(10, 10.0, True)`, `(0, 10.0, False)` and `(-1, 10.0, False)` and record what it returns: 10.0, 90.0, 85.5, 0.0 and -10.0.',
            why: 'These results pin the current behaviour, including the surprising one: a negative quantity gives a negative price instead of an error. A refactoring must keep it.',
            code: {
              language: 'python',
              code: 'def price(qty, unit, member):\n    total = qty * unit\n    if qty >= 10:\n        total = total - total * 0.1\n    if member:\n        total = total - total * 0.05\n    return round(total, 2)',
            },
            state: 'recorded: 10.0, 90.0, 85.5, 0.0, -10.0',
          },
          {
            text: 'Extract the bulk rule into `after_bulk(total, qty)` and call it from `price`. Run the characterization tests.',
            why: 'One small step: if a test fails, this step is the cause. The behaviour of `price` is unchanged because the extracted code is the same expression.',
            learnerCompletes: true,
            state: 'all five recorded results still match',
          },
          {
            text: 'Extract the member rule into `after_member(total, member)`, call it from `price`, and run the tests again.',
            why: 'Now each discount rule lives in one place and the new discount will be a third function, not another branch inside a longer one.',
            code: {
              language: 'python',
              code: 'def after_bulk(total, qty):\n    return total - total * 0.1 if qty >= 10 else total\n\n\ndef after_member(total, member):\n    return total - total * 0.05 if member else total\n\n\ndef price(qty, unit, member):\n    total = qty * unit\n    total = after_bulk(total, qty)\n    total = after_member(total, member)\n    return round(total, 2)',
            },
            state: 'all five recorded results still match: 10.0, 90.0, 85.5, 0.0, -10.0',
          },
          {
            text: 'Commit the restructuring on its own. Handle the negative-quantity behaviour afterwards as a separate change, with a test that first fails.',
            why: 'Whether negative quantities should be rejected is a behaviour decision. Keeping it out of the refactoring keeps both changes reviewable and revertible.',
          },
        ],
        result:
          'Both versions of the function return 10.0, 90.0, 85.5, 0.0 and -10.0 for the five recorded cases (checked by running both in Python 3.11), the discount rules now sit in two named functions, and the question of negative quantities is left for a separate, test-first change.',
        incorrectApproach: {
          approach:
            'While extracting `after_bulk`, raising `ValueError` for a negative quantity because it is obviously wrong, and committing both changes together.',
          whyItFails:
            'The change is no longer behaviour-preserving: callers that passed a negative quantity (a return flow, say) now crash. The characterization test for `(-1, 10.0, False)` fails and, worse, without the test nobody would have noticed until production. A bug fix belongs in its own change with its own test.',
        },
      },
      {
        id: 'recall-refactoring',
        type: 'recall',
        title: 'Recall: what counts as a refactoring',
        item: { kind: 'question', id: 'arch-principles-008' },
      },
      {
        id: 'apply-strategy-steps',
        type: 'application',
        title: 'Application: the order of a refactoring of untested code',
        item: { kind: 'question', id: 'patterns-applied-005' },
      },
      {
        id: 'what-review-is',
        type: 'explanation',
        title: 'Code review: what it adds and how to give feedback',
        depths: {
          refresher: [
            '- A review is a colleague examining a change **before it merges**: correctness, missing cases or tests, design fit, readability, risk, and shared understanding.',
            '- It catches what tests cannot, so passing tests do not replace it.',
            '- Reviews work on **small, single-purpose changes**. Separate mechanical changes (renames, formatting, upgrades) from logic changes.',
            '- Good comments are about the code, specific, and explain why. Mark what **must change** and what is a **suggestion**. Ask questions when unsure.',
            '- Review quickly: slow reviews make developers batch changes, which makes reviews worse.',
          ].join('\n'),
          foundational: [
            'A **code review** is the practice of having someone other than the author read a change before it is merged. Its goals are to find defects and missing cases, to check that the design fits the system, to keep the code readable by people other than its author, and to spread knowledge of the code across the team. Tests answer the question the author thought of; a reviewer asks questions the author did not.',
            '',
            'Review quality depends mostly on the **size and focus** of the change. A reviewer can hold a few hundred lines of one purpose in their head. A pull request that mixes a rename across many files, a library upgrade and a new feature hides each of them from the reviewer, so the logic gets a shallow read. The remedy is to split the work: the mechanical changes are quick to check and easy to revert, and the feature gets full attention. Describing the intent of the change in the description helps too, and automatic formatting and static checks free reviewers to look at design and correctness.',
            '',
            'Feedback should be written so that it can be acted on. Say what you see in the code, not what you think of the person, give the reason, and propose an alternative when you have one. State whether a comment **blocks** the merge or is a **suggestion** or preference, and ask a question when you are unsure of the intent. Acknowledge what is done well. Review promptly: a change waiting for days invites large batches and merge conflicts.',
            '',
            '**Common misconceptions.** "Green tests mean review is a formality" is wrong: tests do not check design, naming, missing cases or risk. "A thorough reviewer reads everything in one sitting" is wrong too; thoroughness comes from a reviewable size. And "review is for catching style problems" misplaces effort: style belongs to formatters, so human attention goes to behaviour and design.',
          ].join('\n'),
        },
        simplifications: [
          'Review tooling, approval rules and ownership files are not covered.',
          'Reviewing for security and performance is mentioned only as part of risk.',
        ],
      },
      {
        id: 'apply-review-size',
        type: 'application',
        title: 'Application: a 2,400-line pull request',
        item: { kind: 'question', id: 'arch-principles-009' },
      },
      {
        id: 'apply-feedback',
        type: 'application',
        title: 'Application: feedback that is hard to give',
        item: { kind: 'question', id: 'leadership-collab-002' },
      },
      {
        id: 'apply-legacy',
        type: 'application',
        title: 'Application: a legacy system nobody understands',
        item: { kind: 'question', id: 'leadership-delivery-005' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Refactoring preserves observable behaviour and goes in small checked steps; bug fixes and features are separate changes.',
          'With no tests, write characterization tests that pin what the code does today before restructuring.',
          'Technical debt is a trade with interest: repay it where it slows the work you are doing.',
          'Review catches what tests cannot, and works best on small, single-purpose changes.',
          'Write comments about the code, with reasons, and separate blocking issues from suggestions.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-refactoring', 'apply-strategy-steps', 'apply-review-size', 'apply-feedback', 'apply-legacy'],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'executed'],
      limitations:
        'Python example run on 3.11 (both versions give 10.0, 90.0, 85.5, 0.0, -10.0). Refactoring definition checked on the Fowler page; review size and speed against Software Engineering at Google chapter 9. Seams, characterization tests, comment style and debt advice are judgement or from unopened books.',
      fingerprint: '224b8c464f1f9078',
    },
  },
])
