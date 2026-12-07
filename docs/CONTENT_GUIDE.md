# Content authoring guide

This guide is for anyone adding questions, system design scenarios, incident scenarios or flashcards.
Adding content never requires touching UI code: put a file in the right folder and it is discovered.

Content you add or change is educational content, licensed under CC BY-NC-SA 4.0 (see
`LICENSE-CONTENT.md`). Do not paste text from documentation or other sources; write it in
your own words and cite the source in `references`.

## Where things live

| Content | Location | Helper |
|---|---|---|
| Questions | `src/content/modules/<module-id>/<subtopic-id>.ts` | `defineQuestions(module, subtopic, [...])` |
| Flashcard concepts | `src/content/concepts/<module-id>.ts` | `defineConcepts(module, [...])` |
| System design scenarios | `src/content/designs/<name>.ts` | `defineDesign({...})` |
| Incident scenarios | `src/content/incidents/<name>.ts` | `defineIncident({...})` |
| Study tracks | `src/content/tracks/<name>.ts` | `defineTrack({...})` |
| Code Lab exercises | `src/content/exercises/<name>.ts` | `defineExercises([...])`; schema in `src/domain/content/exercise.ts` |
| Primers | `src/content/primers/<module-id>.ts` | `definePrimers(module, [...])`; schema in `src/domain/content/primer.ts`, one per subtopic |
| Registry concepts | `src/content/knowledge/concepts/<foundation-domain>.ts` | `defineKnowledge([...])`; schema in `src/domain/content/knowledge.ts` |
| Foundations checklist | `src/content/knowledge/foundations/<foundation-domain>.ts` | `defineFoundations(domain, [...])` |

Each file has one default export. Module and subtopic ids are defined in `src/content/curriculum.ts`.
The schema, with comments on every field, is `src/domain/content/schema.ts`. Read it before writing.

Finished examples of every kind:

- `src/content/modules/collections-streams/aggregation.ts` (single choice, predict the output, runnable snippet)
- `src/content/modules/kafka/producers.ts` (multiple choice)
- `src/content/modules/spring-hibernate/transactions.ts` (true/false)
- `src/content/modules/financial/numeric-precision.ts` (fill in the blanks)
- `src/content/modules/distributed-systems/resilience.ts` (matching)
- `src/content/modules/databases/migrations.ts` (ordering)
- `src/content/modules/concurrency/memory-model.ts` (line selection)
- `src/content/modules/system-design/requirements-estimation.ts` (numeric)
- `src/content/modules/financial/interest-accrual.ts` (open-ended with rubric)
- `src/content/modules/databases/indexing-plans.ts` (execution plan with exhibits)
- `src/content/designs/distributed-rate-limiter.ts` (system design scenario)
- `src/content/incidents/hikari-pool-exhaustion.ts` (incident scenario)
- `src/content/concepts/spring-hibernate.ts` (flashcard concepts)

## Validate your work

```
npm run content:validate -- --only modules/kafka     # only files whose path contains the fragment
npm run content:validate                              # everything, including cross-file checks
npm run content:report                                # also regenerates docs/COVERAGE.md
npm run content:snippets                              # runs every snippet that declares expectedOutput
```

The validator must report zero errors for your files. Warnings should be read and either fixed or understood.

## Ids

- Lowercase kebab-case, unique across all content, never reused and never renamed.
- Questions: `<module-short>-<subtopic-short>-<nnn>`, for example `kafka-consumers-004`.
- Designs: `design-<name>`. Incidents: `incident-<name>`. Concepts: `concept-<module-short>-<name>`.
- Progress is stored against ids. If the **answer key** of an existing item changes, bump its `rev`.
  Do not bump `rev` for wording fixes.

## What makes a good item

The audience is an experienced backend engineer preparing for Senior, Lead and Staff interviews.
They have used these technologies in production. They may have gaps in internals and theory.

1. **Test reasoning, not recall.** Prefer "what happens when", "why does this fail", "which change fixes it"
   over "what is the default value of". Difficulty must come from depth of reasoning, never from obscure
   terminology or trick wording.
2. **One unambiguous correct answer** for auto-graded items. If a senior engineer could reasonably argue
   for another option, rewrite the question or the option. State the assumptions that matter
   (versions, isolation level, configuration) in the prompt.
3. **Plausible distractors.** Every wrong option must be something a competent engineer might believe.
   No joke options, no "all of the above", no "none of the above".
4. **No length tell.** The correct option must not be systematically the longest or the most qualified.
5. **Every option has a rationale** that explains why it is right or wrong in its own terms.
6. **No unsupported absolutes.** Avoid "always", "never", "guarantees" unless the specification says so.
7. **Version-aware.** Fill `versions` whenever behaviour depends on a version. Do not present behaviour of
   old versions as current. Be especially careful with: Java virtual threads and pinning (changed in
   Java 24), Kafka KRaft and the newer consumer rebalance protocol, Hibernate 6 and later, Spring Boot 3,
   Python free-threaded builds (3.13 and later), PostgreSQL version differences.
8. **Generic and fictional.** No real company's internal systems, no real people, no personal data.
   Use invented service and company names.
9. **English only.**

### Difficulty

| Level | Meaning |
|---|---|
| foundational | A fact or mechanism a mid-level engineer should know. Use sparingly. |
| intermediate | Applying a mechanism to a concrete situation. |
| advanced | Combining mechanisms, reasoning about failure or trade-offs. |
| expert | Subtle interactions, specification-level reasoning, staff-level judgement. |

Most items should be intermediate or advanced. Keep foundational items below about 15% of a module.

### Choosing format and interaction

`format` is the pedagogical label; `interaction` is how the learner answers. Allowed pairs are in
`FORMAT_INTERACTIONS` in the schema. Use the full range. In a module of 9 or more questions, use at
least 5 different interactions.

| Interaction | Use it for | Notes |
|---|---|---|
| `single` | One best answer | 4 or 5 options is the norm |
| `multi` | Several correct statements | Say "select all that apply"; 2 to 4 correct out of 5 to 7 |
| `boolean` | One precise statement | The statement must be clearly true or clearly false as written |
| `fill-blanks` | Completing code | `{{blankId}}` placeholders; each blank is a dropdown with its own options |
| `matching` | Concept to definition, problem to pattern | Add one or two unused items on the right |
| `ordering` | Procedures, lifecycles, request flows | 4 to 7 steps with exactly one defensible order |
| `line-select` | Find the faulty line | 1-based line numbers; add `lineNotes` for tempting lines |
| `numeric` | Estimation, complexity counts | Give a tolerance; show the worked calculation in the explanation |
| `open` | Interview questions, case studies, behavioural | Rubric, red flags, structured follow-ups with model answers |

Choose the format by what the number measures. Use `complexity` when it is an operation count or cost that follows from an algorithm (for example the characters copied by a naive string join). Use `estimation` for back-of-the-envelope sizing: traffic, storage, replicas, retry fan-out, quorum sizes. Set `fullWithinPct` wide enough to accept the rounding the explanation itself teaches, such as rounding a day to 100,000 seconds.

Every module needs at least two `open` questions, because mock interviews are built from them.
On `open` questions every follow-up needs a `modelAnswer`, and follow-ups must not get easier.

### Fields that people get wrong

- `title`: a short neutral label for lists. It must not reveal the answer.
- `prompt`: self-contained. Put code, plans and logs in `exhibits`, not in the prompt text.
- `explanation`: teach the mechanism. Someone who got it wrong should understand why after reading it.
- `productionImplications`: what this means when running real systems: failure modes, tuning, monitoring.
- `misconceptions`: beliefs people really hold, with corrections. These become flashcards.
- `modelAnswer`: how a strong candidate would say it aloud, in first person, in under a minute for
  ordinary questions. Not a copy of the explanation.
- `followUps`: what an interviewer would ask next, with the key points of a good answer.
- `prerequisites`: short phrases naming concepts, not ids.
- `estimatedSeconds`: realistic for a prepared candidate. Auto-graded items are normally 45 to 180.
- `hints`: optional, at most three, from gentle to strong. Using a hint reduces the score.
- `flags.shuffle: false`: only when option order carries meaning.

### Text formatting

Text fields accept a small Markdown subset: paragraphs separated by a blank line, `**bold**`, `*italic*`,
`` `inline code` ``, `[links](https://…)`, bullet lists (`- `), numbered lists (`1. `) and fenced code
blocks. No headings, tables, HTML or nested lists.

Write code with the `code` template tag so it can be indented naturally:

```ts
import { code, defineQuestions } from '@/content/define'

exhibits: [{ id: 'program', kind: 'code', language: 'java', code: code`
  public class Example {
      public static void main(String[] args) { System.out.println("hi\n"); }
  }
` }]
```

Inside `code`, backslashes are kept as written. The only escapes are `` \` `` for a backtick and `\${`
for a literal `${`.

### Runnable snippets

"Predict the output" items must be correct by execution, not by reasoning. When an exhibit is a complete
program (a Java file with `main`, or a Python script), set `expectedOutput` to its exact standard output.
`npm run content:snippets` runs it and compares. Set `requires: 'java21'` (or a Python version) when the
snippet needs something newer than Java 17 or Python 3.11. Set `review.method` to `executed` only if you
really ran it. The application never executes code and tells the learner so.

### References

- At least one per item. Prefer official documentation, specifications (JLS, RFCs), JEPs, KIPs and PEPs,
  and well-known books. For books give a `locator` (chapter or section); add a `url` only when the publisher offers the full text free online, as with the Google SRE books, where the chapter can go in the title instead.
- Only `https://` URLs. Prefer stable pages (versioned API docs, numbered proposals) over blog posts.
- `npm run content:links` checks every URL. Do not invent URLs: a missing link is better than a wrong one.

### Answer cues

A test-wise reader picks the longest, most qualified option. The bank must not reward that.

- The validator warns when the correct single-choice option is at least 25% longer than
  every other option. Move qualifiers and justification into the `rationale`, or give wrong
  options comparable, specific and still clearly wrong detail.
- Absolute words (always, never, only) should appear in right and wrong options alike;
  `docs/COVERAGE.md` measures both.
- Options are shuffled when shown, but write them as if they were not: do not always put
  the answer first.

### Counting rules

`npm run content:report` generates the counts in `docs/COVERAGE.md` and in the README's "At
a glance" block, and CI fails when either is out of date. Never type a count into the README.

- An **item** is a question, a full system design scenario or an incident scenario.
  Curriculum targets count items.
- A **drill** (code review, evidence reading, low-level design) is a question with a skill
  tag. It is counted once, as a question.
- **Code Lab exercises**, **primers** and **flashcard concepts** are counted separately and
  are not items.
- A format or answer type counts as "in use" when at least one question has it.

### Review status

New items start as `review: { status: 'draft', on: 'YYYY-MM-DD' }`. A second reader who checks the answer
key and the facts sets `reviewed`. `verified` is for items whose key was confirmed by execution or against
the primary source, with `method` saying which.

New reviews also record what they covered, so that a status never claims more than was done:

```ts
review: {
  status: 'reviewed',
  method: 'docs',
  on: '2026-12-07',
  by: 'human',                        // 'author', 'second-model' or 'human'
  checks: ['key', 'distractors', 'claims', 'versions'],
  fingerprint: '3f0c9a1d2b7e4a10',    // npm run content:fingerprint -- <id>
  limitations: 'The JDK 25 behaviour was not checked.',
}
```

- `checks` lists only what was actually done: `key`, `distractors`, `explanation`,
  `rubric`, `references`, `claims` (against cited primary sources), `compiled`,
  `executed`, `output`, `versions`.
- The validator rejects records that contradict themselves or the item:
  - `reviewed` or `verified` with an empty `checks`;
  - `compiled`, `executed` or `output` on an item without code;
  - `output` without `executed`;
  - `verified` by a second model, which is a reading, not verification;
  - `verified` without `claims`, `executed` or `output`;
  - a `fingerprint` that no longer matches, meaning the item changed after the review.
- Never promote items in bulk after a generation or review pass. Promote an item only for
  the checks that were really done to it.
- Records written before these fields existed omit them and keep their original meaning.
  They are not upgraded retroactively.

## System design scenarios

A scenario has fifteen sections (`problem` … `cost`). Each section has:

- `brief`: shown before submission. For `problem` this is the problem statement. For the others it tells
  the learner what to produce, without giving the answer.
- `prompts`: what the learner writes about.
- `reference`: revealed after submission. One sound answer; never claim it is the only one.
- `rubric`: self-assessment criteria (`must`, `senior`, `staff`).

Also required:

- `capacity`: givens and numeric steps with worked solutions.
- `variants`: at least two architectures as graphs. The first is the primary reference. Each states when
  to prefer it and what it costs. Lay nodes out left to right with about 220 px between columns and
  120 px between rows.
- `checks`: structural rules evaluated on the learner's diagram (see `src/domain/lab/checks.ts`).
  They can only see node kinds and connections. Keep them few and defensible. The primary reference must
  pass every `required` and `anti-pattern` check; the validator enforces this.
- `injections`: at least three failure injections chosen from the fixed list of kinds, each with a
  narrative, a question, a reference adaptation, a rubric and tempting wrong turns.

## Incident scenarios

An incident is an investigation, not a quiz. The learner sees the alert and the `initialEvidence`, spends
a time budget on diagnostic `steps` that reveal more evidence, then commits to a root cause, mitigations
and permanent fixes.

- Evidence must be internally consistent: timestamps, counts and names must agree across exhibits.
- The alert and captions describe; they never interpret.
- Include at least one tempting but low-value or misleading step, and wrong hypotheses that the evidence
  specifically rules out. Say how in `why`.
- Exactly one hypothesis is the `root`. A trigger that is true but not the cause is `contributing`.
- All data is fictional.

## Code Lab exercises

Exercises live in `src/content/exercises/sql.ts` and `python.ts`. `npm run content:exercises`
runs them through the same engines and grading code as the app. Use `-- --only <id>` while
you work on one.

- **Python `cases`:**
  - `call` is an expression evaluated in the learner's namespace.
  - `expect` must be a Python **literal**: numbers, strings, `True`/`False`/`None`, and
    tuples, lists, dicts and sets of literals. It is parsed before the learner's code runs.
  - The comparison is strict: types must match exactly, floats match within a relative
    1e-9, and custom objects never compare equal. To test an exception, call
    `raises(lambda: f(...), ValueError)` with `expect: 'True'`.
  - Test only what the prompt specifies. If an edge matters, specify it in the prompt
    first.
- **SQL `datasets`:** extra complete alternatives to `setup` that the learner never sees.
  Submit passes only if the result matches the reference on every one.
  - Use them to make a plausible mistake visible: a NULL, a tie, a boundary timestamp, a
    duplicate, another year.
  - The `label` describes the data neutrally and must not give the answer away.
  - Each data set should reject at least one negative; the verifier prints a note when
    one rejects none.
- **`negatives`:** 3 to 5 wrong solutions that a real engineer might submit, each with a
  one-sentence `mistake`. The verifier fails if any of them passes.
  - A syntax error or a run-time error is not a negative; the mistake must produce a
    wrong result.
  - If a plausible mistake passes, add a case or a data set that catches it.
  - Tied rows come back in a plan-dependent order, so a mistake that only reorders ties
    may pass by luck. Do not record it as a negative.
- Never change a `solution` to make a check pass. If you think one is wrong, report it.
- Java exercises stay static: Java never runs in the browser.

## Concept registry

A registry concept is the unit of learning. It is different from a flashcard, which lives in
`src/content/concepts/` and keeps its old name.

- **One concept, one idea.** Make a concept as small as one idea that can be assessed on its
  own, and as large as one idea that is worth naming in an interview. "Hash table" is a
  concept; "collisions" is an objective of it.
- **The summary says what the concept is,** in one or two sentences. Explanations stay in
  primers and lessons, and the registry points to them.
- **Objectives start with a verb** and have a level (1 to 4) and an interview relevance.
  - Levels describe what can be done, not who the learner is.
  - Relevance is an editorial judgement, not a measured frequency.
- **Prerequisites** must form an acyclic graph. `related` links may form cycles.
  `alternatives` names concepts that solve the same problem differently; discrimination
  practice uses them.
- **Assessments map existing items to one objective each,** with the evidence dimensions the
  item really exercises for this concept.
  - Map an item only if answering it requires the objective. Mentioning the concept in
    passing is not enough.
  - An item can assess several concepts, but only one objective of each.
  - Validation rejects dimensions an item cannot give. Recognition needs options; recall
    and communication need an answer written without options; retention is never declared
    because it is derived from delayed attempts.
  - Validation warns when the item's difficulty does not fit the objective's level.
- **Readings** are copied from the references of mapped items, or added with the same care as
  item references.
- **Review.** A concept carries a review record like any item, and the fingerprint covers its
  mappings. A changed mapping needs a new review.

The foundations checklist records, per foundations domain, each topic of the curriculum, what
the content offered at the audit, and which concepts now model it. Do not edit the `audit`
block to describe later work: add concepts and list them in `concepts` instead.
`npm run content:report` regenerates `docs/FOUNDATIONS.md` from both.

## Lessons

A lesson in `src/content/lessons/<id>.ts` teaches a few connected registry concepts. It
refers to existing items for practice and never copies a question. The exemplar is
`hash-tables-and-hashmap.ts`.

- **Objectives** are registry objectives (`{ concept, objective }`). The prerequisites are
  usually the taught concepts' prerequisites that the lesson does not teach.
- **Steps** follow the sequence in `docs/LEARNING_SCIENCE.md`. A lesson uses only the steps
  it needs:
  - prerequisites;
  - quick check (1 to 5 items);
  - explanation;
  - diagram;
  - worked example;
  - guided practice;
  - recall;
  - application;
  - transfer;
  - summary.
- **Explanations** come in up to four depths: refresher, foundational, mechanism,
  production. Each depth must stand on its own, because the learner may open any of them
  first. List what the text simplifies on purpose under `simplifications`.
- **Diagrams** use the exhibit kinds of questions. Each has a stated purpose (what to
  notice) and a full text alternative.
- **Worked examples** have:
  - a problem and its assumptions;
  - steps, each with the reason it is needed, and an optional state after the step;
  - a result;
  - a plausible incorrect approach and why it fails;
  - optionally, the item to try next.

  Mark a step `learnerCompletes` to make a completion problem: the learner writes it before
  it is revealed. Check every number in an example by hand.
- **Practice steps:**
  - Guided practice must be a question, since only lesson questions carry the context that
    marks them as assisted.
  - Recall must be a question (asked recall-first) or a design.
  - An item can appear in only one step, and never in an independent step after it was
    practised with support.
  - A transfer item must be mapped with the `transfer` dimension to a concept the lesson
    teaches, and the step says in one sentence how the context differs.
  - Validation warns when a practice item is not mapped to a taught concept.
- **Completion** names the checkpoint steps. They must be independent steps (quick check,
  recall, application, transfer). A lesson is complete when each has an attempt; the
  attempts, not the completion, are the evidence.
- **Review.** A lesson carries a review record like any item (`npm run content:fingerprint
  -- lesson:<id>`). New lessons start as drafts.

Resources are referred to as `{ kind, id }`. What each kind opens, and whether it can
produce evidence, is declared once in `src/domain/content/resources.ts`. Opening a resource
never produces evidence.

## Goals

Goals live in `src/content/goals.ts` and are validated with the rest of the content.
- **Scope:** list concepts, foundation domains or modules. Prefer domains and modules over long
  concept lists, so new concepts join the goal without an edit.
- **Interview goals** need `horizonDays`, or `usePriorities` to take the scope and the date from
  the learner's plan settings.
- **Relevance overrides** change a concept's importance for one goal only. Write them as
  editorial judgement, and never describe them as interview statistics.
- **Never put learning history in a goal.** Progress is always derived from attempts.
- Mark a goal `foundational` when level 1 material is its point, so the planner treats it as new
  material whatever the learner's foundations setting.
