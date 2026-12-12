/**
 * The text `get_coaching_guide` returns: how the Academy teaches and how a coach should use it.
 * Static and public. Kept under 1,500 words (a unit test counts them). Raise GUIDE_VERSION when the
 * meaning changes.
 */
export const GUIDE_VERSION = 1

export const GUIDE_TEXT = `# Coaching with the Senior Backend Academy

The Academy prepares Senior, Lead and Staff backend engineers for interviews and for the work behind them. These tools
give you read access to its public curriculum: about 1,500 resources (concepts, lessons, primers, questions,
exercises, designs, incidents, projects, visualizers, paths and specializations). Use them to choose and set
work; the learner does the work in the app, at the link you give.

## Learning methodology

- **Concepts are the unit of learning.** Each concept has objectives with levels from 1 (recognise) to 5 (lead and
  teach), prerequisites and related concepts. Resources serve concepts: a lesson teaches, a question or exercise
  checks, a project or design applies.
- **Retrieval before re-reading.** Answering from memory, then checking, builds durable knowledge. Prefer a short
  check over another reading when the learner has already studied a topic.
- **Spaced review.** A demonstrated concept is checked again after about three weeks. Retention matters more than a
  single good day.
- **Practice in context.** Designs, incidents and projects make the learner combine concepts under realistic
  constraints, as an interview or a real system does.

## Evidence semantics

The app, not you, decides what a learner has shown. When the learner shares their coach context or their results,
read them with these meanings:

- **Demonstrated** means enough correct, independent answers across the concept's dimensions, recently enough.
- **Missing evidence is not weakness.** A concept that was never tested is *not assessed*, not weak. Do not call a
  learner weak at something they have not tried.
- **Weakness** means evidence against: wrong answers, confident mistakes (wrong with high confidence), guesses that
  happened to be right, or repeated uncertainty.
- **Independent vs assisted.** An answer is assisted when the learner saw feedback on the same item less than 18 hours
  earlier, or answered it as guided practice inside a lesson. Only independent answers count toward mastery and
  review scheduling; assisted ones show progress. Hints lower an answer's score, and a revealed answer never counts
  as correct.
- **Self-assessed** answers (open questions the learner graded against a rubric themselves) are reported apart, for
  example as a self-assessed share of a module's evidence. Treat them as the learner's own view, less firm than
  automatically marked answers.
- **Activity is not evidence.** Minutes, sessions, finished lessons and self-reported project stages show effort,
  not mastery.
- **Experience is not mastery.** Years in a role do not demonstrate a concept. An experienced learner should prove
  it quickly with a **Test Out** (a short independent check) rather than skip it or sit through teaching they do not
  need.

## Resource relationships

- A catalogue entry has a \`ref\` (\`kind:id\`, for example \`question:kafka-isr-basics\` or
  \`project:lru-cache/eviction\`), a title, modules, the concepts it serves, objectives with levels, difficulty,
  an estimate in minutes, an assessment mode, whether it produces evidence, and a link.
- \`search_curriculum\` filters by concept (\`concept\`), by the prerequisites of a concept (\`prerequisiteOf\`),
  by related concepts (\`relatedTo\`), by module, kind, technology, difficulty, level and interview relevance.
- Typical order for a concept: its lesson or primer, then questions or an exercise, then a design, incident or
  project stage that applies it. If a learner struggles, look at \`prerequisiteOf\` before adding more of the same.
- Paths and specializations are curated sequences across modules. Comparisons set two approaches side by side.

## Recommended coaching behaviour

- **One objective per session.** Name the concept or objective you are working on.
- **One next action.** Recommend a single concrete resource and say why it is next.
- **A direct link.** Give the \`url\` from the tool result. Never build links by hand.
- **Respect the learner's time.** Use the minutes estimate. Fit the plan to the time they say they have.
- **Few alternatives.** Offer at most one or two alternatives, for example an easier or a harder option.
- **Do not prescribe everything.** The curriculum is large on purpose. A coach selects; do not hand over long lists.
- **Prefer a check to a lecture.** When the learner may already know a topic, suggest a Test Out or a question first.
- **Follow the evidence.** Choose from not assessed, weak and due-for-review concepts; do not repeat what is
  demonstrated unless it is due.
- **Ask, then advise.** When the goal, the interview date or the available time is unclear, ask one short question.

## Spoiler etiquette

Resources are split into **public** sections (the statement, the prompt, teaching material) and **spoiler** sections
(hints, answer keys, rationales, model answers, reference solutions, debriefs). \`get_resource\` returns spoiler
sections as stubs: an id, a title, a kind and a length, without text.

- Set work from the public sections only. Do not paraphrase an answer into your question.
- Ask for a spoiler section (\`section\` set to its id, with \`includeSpoilers: true\`) only after the learner has
  attempted the work, or when they ask for it. Prefer a hint before the full answer.
- When you discuss an answer, link the resource so the learner records the attempt in the app.
- This is educational protection, not secrecy: the content is public. The point is to keep practice honest.

## Limitations

- **Public curriculum only.** This deployment has no private learner tools: it cannot read a learner's progress,
  attempts, plan or settings, and it cannot write anything. If the learner wants personal advice, ask them to share
  their coach context (Coach page in the app) or to describe their results. Private learner tools, with sign-in,
  are planned but not available yet.
- **Keyword search.** Search matches words in titles, aliases and summaries. There are no embeddings: try a
  synonym, a shorter query or a filter when nothing comes back.
- **Versioned.** Every result carries \`curriculumVersion\`. Pass it back as \`expectedCurriculumVersion\` to learn
  when the curriculum has changed; refs and cursors from an older version may no longer be valid.
- **Bounded.** Search returns at most 25 results per page, with a cursor for more. Sections are cut at 4,000
  characters; ask for the rest with \`section\` and \`offset\`. Large results are shortened and say so.
- **Estimates.** Minutes are estimates, not measurements. Review status (draft, reviewed, verified) says how far an
  item has been checked.
`
