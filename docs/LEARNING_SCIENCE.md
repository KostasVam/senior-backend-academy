# Learning science: rationale, decisions and limits

This document explains why the Academy teaches and measures the way it does.
- **What it covers:** for each important decision, the evidence behind it, how strong that evidence is for this audience, what the application actually does, and how the decision could be evaluated.
- **The algorithms themselves** are specified in `ALGORITHMS.md`.
- **The work plan** is `PART4_PLAN.md`.

**Status.** The Academy is not a validated educational intervention.
- The studies below concern other populations, mostly school and university students, in laboratories and classrooms. They also used other materials and other outcome measures.
- Applying them to experienced software engineers who study alone is a reasoned adaptation. Nothing here claims that the application is scientifically proven to improve learning, interview results or professional performance.

## How claims are labelled

Every decision below carries one of four labels:

| Label | Meaning |
|---|---|
| **Research-supported** | A consistent finding across reviews or meta-analyses, in several settings |
| **Context-dependent** | Supported, but the reviews report moderators that matter for this audience or material |
| **Product adaptation** | Our translation of a finding into a feature; the translation itself is untested |
| **Heuristic** | A number or rule we chose; it is not derived from research and can be changed |

## Sources

All bibliographic details were checked against Crossref or Europe PMC records on 2026-12-07. Any figure quoted below was read in the source itself, in its abstract or full text as stated; none comes from a secondary summary.

| # | Source | Read |
|---|---|---|
| D13 | Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques: Promising directions from cognitive and educational psychology. *Psychological Science in the Public Interest*, 14(1), 4–58. https://doi.org/10.1177/1529100612453266 | Abstract |
| DH21 | Donoghue, G. M., & Hattie, J. A. C. (2021). A meta-analysis of ten learning techniques. *Frontiers in Education*, 6, 581216. https://doi.org/10.3389/feduc.2021.581216 | Full text |
| C06 | Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin*, 132(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354 | Full text |
| PR18 | Pan, S. C., & Rickard, T. C. (2018). Transfer of test-enhanced learning: Meta-analytic review and synthesis. *Psychological Bulletin*, 144(7), 710–756. https://doi.org/10.1037/bul0000151 | Full text (accepted manuscript) |
| F14 | Freeman, S., Eddy, S. L., McDonough, M., Smith, M. K., Okoroafor, N., Jordt, H., & Wenderoth, M. P. (2014). Active learning increases student performance in science, engineering, and mathematics. *PNAS*, 111(23), 8410–8415. https://doi.org/10.1073/pnas.1319030111 | Full text |
| B18 | Bisra, K., Liu, Q., Nesbit, J. C., Salimi, F., & Winne, P. H. (2018). Inducing self-explanation: A meta-analysis. *Educational Psychology Review*, 30(3), 703–725. https://doi.org/10.1007/s10648-018-9434-x | Full text |
| BR19 | Brunmair, M., & Richter, T. (2019). Similarity matters: A meta-analysis of interleaved learning and its moderators. *Psychological Bulletin*, 145(11), 1029–1052. https://doi.org/10.1037/bul0000209 | Abstract |
| M17 | Mayer, R. E. (2017). Using multimedia for e-learning. *Journal of Computer Assisted Learning*, 33(5), 403–423. https://doi.org/10.1111/jcal.12197 | Abstract |
| S19 | Sweller, J., van Merriënboer, J. J. G., & Paas, F. (2019). Cognitive architecture and instructional design: 20 years later. *Educational Psychology Review*, 31(2), 261–292. https://doi.org/10.1007/s10648-019-09465-5 | Full text, searched |
| W20 | Wisniewski, B., Zierer, K., & Hattie, J. (2020). The power of feedback revisited: A meta-analysis of educational feedback research. *Frontiers in Psychology*, 10, 3087. https://doi.org/10.3389/fpsyg.2019.03087 | Full text (first 84%) |

Notes on the sources:
- W20 was published on 22 January 2020 in volume 10, which is the 2019 volume. This is why its DOI contains "2019".
- D13 is a monograph that rates utility; it is not a meta-analysis. Where only its abstract was read, only its utility ratings are used here.
- Mayer's effect sizes differ between editions of his work. The values here are the 2017 medians, and are quoted only as such.

## The learner, and why expertise matters most

The target learner has a computer science degree and years of backend practice. For instruction, this is the most important fact, because the clearest moderator in this literature is the learner's prior knowledge:

- **The expertise reversal effect** (S19): guidance that helps novices can become redundant, and even counterproductive, as expertise grows. S19 describes it as a variant of the element interactivity effect.
- **Prior knowledge as a boundary:** M17 names "stronger for low- rather than high-knowledge learners" as a boundary condition of some multimedia principles.
- **Learner ability in DH21:** the techniques had a positive effect for low-ability students (d = 0.47, 58 effects) and a slightly negative one for high-ability students (d = −0.11, 28 effects). The authors warn that this rests on few studies.

Professional seniority does not mean that every prerequisite has been mastered. The same engineer can be an expert in transaction isolation and a novice in page tables.

**Decision (product adaptation):** expertise is judged per concept, from evidence. It is never judged per person.
- Instruction is offered where the evidence is missing or shows errors.
- Where the learner has independently demonstrated a concept, the application offers to skip it (Test Out, refresher depth).
- A learner can always skip instruction voluntarily. A skip is recorded as a skip, not as competence.

## 1. Retrieval practice

**Evidence.**
- D13 rates practice testing as high utility, "because they benefit learners of different ages and abilities and have been shown to boost students' performance across many criterion tasks and even in educational contexts".
- DH21 finds d = 0.74 for practice testing, over 374 effects.
- PR18 finds that testing transfers to new contexts relative to restudy, with d = 0.40 (95% CI 0.31 to 0.50). Transfer depends on three moderators:
  - response congruency between practice and final test;
  - elaborated retrieval practice or elaborative feedback;
  - accuracy on the initial test.

  Transfer is weakest to rearranged stimulus-response items and to problems involving worked examples. In the publication-bias-adjusted model the intercept falls to about zero: without those moderators, little transfer is expected.

**Label.**
- Research-supported for retention of practised material.
- Context-dependent for transfer.

**What the application does.**
- **Free recall.** Open questions, recall segments in lessons, flashcards and mock interviews ask for answers without options.
- **Recall before revealing options.** This is a setting, and it is always on in lesson recall segments. The learner types an answer, or states that they do not know, before the options of a choice question appear. The recall and the recognition that follows are kept apart:
  - the recognition answer is graded automatically, as before;
  - the recall text is self-assessed against the explanation, or left unassessed;
  - neither is counted as the other.
- **Prediction before reveal.** "Predict the output" items and timeline examples ask what will happen before the explanation is shown.
- **Corrective feedback after each attempt:** see section 5.
- **Multiple choice** stays, because it is quick and can be graded objectively. It is recorded as recognition evidence only.

**Limits.**
- Self-assessed recall depends on the learner's honesty and judgement, so it is capped and reported separately. The 85% self-assessment cap already exists.
- Spoken explanation ("explain it aloud") can be rehearsed, with a timer as in the Story Bank, but the application cannot assess it. Only a human interviewer can.

## 2. Distributed practice

**Evidence.**
- D13 rates distributed practice as high utility. DH21 finds d = 0.85 over 150 effects, but its unique sample is dominated by very few large studies.
- **C06** is a meta-analysis of 839 assessments in 317 experiments:
  - the gap between study sessions that maximises retention grows as the retention interval grows;
  - for retention intervals of months, the authors expect the best gap to be "well in excess of 1 day".
  - The evidence is thin exactly where this application operates. 80% of the accuracy differences used retention intervals under one day, and only 4% used intervals over a month.
  - The material was verbal recall (word lists, paired associates). Conceptual and technical material was not studied.
  - The authors say they cannot state the optimal gap with certainty.

**Label.**
- Research-supported that spacing beats massing.
- Context-dependent for intervals.
- Heuristic for every specific interval number.

**What the application does.**
- **The scheduler.** The existing scheduler is a softened SM-2, rebuilt from attempt history (see `ALGORITHMS.md`, section 4). It already schedules each item at growing intervals, shortens the interval after a lapse, and caps intervals so that everything is seen again before an interview date. Part 4 keeps it; there is one scheduler, not two.
- **Concept-level retention** (Part 4) is derived from the same attempts:
  - Delayed retrieval means an independent, correct attempt on a concept at least a minimum interval after the concept was last demonstrated.
  - It counts most when the item is a different one from the item first used, because repeating a familiar item measures memory for that item, not necessarily for the concept.
- **The study stages are named in the interface:**
  - immediate practice (the same session);
  - short-term consolidation (1 to 3 days);
  - delayed retrieval (about 7 to 14 days);
  - long-term maintenance (30 days and more).
- **Initial intervals:** the default ladder is 1, 3, 7, 14 and 30 days, then 60 to 90. These numbers are product heuristics, not research results. The interview-date cap and the learner's chosen retention horizon adjust them.

## 3. Worked examples and guidance fading

**Evidence.** S19 reviews:
- **the worked-example effect:** for novices, studying worked solutions can help more than solving equivalent problems;
- **the completion-problem effect:** first proposed for introductory computer programming, where learners finish partially written programs;
- **the guidance-fading effect:** worked examples should be "faded out and replaced by problems" as expertise grows, because they then become redundant.

The effects are shown mainly for novices and for material with high element interactivity. PR18 adds that testing transfers poorly to worked-example problems. This argues for real problem-solving after examples, not for more examples.

**Label.** Research-supported for novices; context-dependent for experts.

**What the application does.**
- **Lesson segments follow the fading sequence:**
  1. explanation;
  2. fully worked example, where every step states why it is needed;
  3. guided practice, with support visible;
  4. completion problem, where the learner writes the hidden steps;
  5. independent problem;
  6. transfer problem.
- **No stage is compulsory.** The engine starts at the first stage the learner's evidence does not already cover.
- **Guided practice is recorded as assisted.** It never counts as independent evidence, however well it goes.

## 4. Self-explanation and elaboration

**Evidence.**
- **B18** (69 effects, 5,917 participants): prompted self-explanation gives g = 0.55 (95% CI 0.45 to 0.65). The effect holds across:
  - problem solving, worked examples and text;
  - conceptual and procedural knowledge;
  - subject areas.

  Only 4 effects come from professional programmes. Most studies did not report time on task, so the authors caution that the effect per minute may be overstated.
- **D13** rates self-explanation and elaborative interrogation as moderate utility.
- **DH21** finds d = 0.54 and 0.56 respectively.

**Label.** Research-supported, with thin evidence for adult professionals.

**What the application does.**
- Open questions, worked-example steps, recall segments and incident debriefs ask:
  - why the mechanism works;
  - what problem it solves;
  - what would change if an assumption changed;
  - when not to use it.
- Answers are compared with concept-specific rubrics and reference explanations. They are never scored by length: rubric criteria name ideas, and ticking them is the learner's own judgement.

## 5. Corrective feedback

**Evidence.** W20 (435 studies, 994 effects) finds a medium overall effect, d = 0.48 after outlier removal. The heterogeneity is very high (I² about 83%), and the authors conclude that feedback "cannot be understood as a single consistent form of treatment". The type of feedback matters most:

| Feedback type | d | 95% CI | Effects |
|---|---|---|---|
| High-information | 0.99 | 0.82 to 1.15 | 42 |
| Corrective | 0.46 | 0.39 to 0.55 | 238 |
| Reinforcement or punishment | 0.24 | 0.06 to 0.43 | 39 |

**Label.** Research-supported that informative feedback beats bare right or wrong. The size of the benefit varies widely.

**What the application does.**
- **Feedback on each option.** Every option already carries a rationale that says why it is right or wrong. Every question carries misconceptions with corrections. Feedback names:
  - the option the learner chose and why it fails;
  - the misconception it matches, when one is recorded;
  - the prerequisite concept to review, from the registry;
  - the next practice step.
- **No guessing at beliefs.** The application never infers a belief the answer does not establish. A wrong choice shows the rationale for that choice, not a guess about the learner's reasoning.
- **"I knew it" and wrong.** A confident wrong answer is treated as the strongest signal of a misconception. This is already in the scheduler and the roadmap.

## 6. Interleaving and discrimination

**Evidence.** BR19 is a meta-analysis of 59 studies:
- **Overall:** interleaving gives g = 0.42.
- **By material:**
  - paintings g = 0.67;
  - mathematical tasks g = 0.34;
  - expository texts: no significant effect;
  - words: blocking was better, g = −0.39.
- **Moderators:** interleaving helps more when categories are similar to each other and varied within, and when the material is complex.

D13 rates interleaved practice as moderate utility. DH21 finds d = 0.47.

**Label.** Context-dependent.

**What the application does.**
- **When it interleaves.** Interleaving is used for discrimination between concepts the registry marks as alternatives: optimistic and pessimistic locking, queue and log, Strategy and State. It is offered only once the learner has some evidence on each concept of the pair.
- **The test.** The learner must decide which mechanism applies, without being told the topic.
- **Blocked practice** stays the default for an unfamiliar concept.
- **No universal rule.** The application does not assume interleaving helps everywhere: expository material showed no reliable benefit.

## 7. Multimedia and cognitive load

**Evidence.**
- **M17** reviews 12 principles, with these 2017 median effect sizes:
  - multimedia: d = 1.67, over five comparisons;
  - coherence 0.70;
  - signalling 0.46;
  - redundancy 0.87;
  - spatial contiguity 0.79;
  - temporal contiguity 1.30;
  - segmenting 0.70;
  - pre-training 0.46;
  - modality 0.72.

  Some principles are weaker for high-knowledge learners.
- **S19** grounds these principles in the limits of working memory for new information.

**Label.**
- Research-supported for novices in short lessons.
- Context-dependent for experts.

**What the application does.**
- **Purposeful diagrams.** Every diagram segment declares its educational purpose and has a full text alternative. There are no decorative images.
- **Explanations sit next to the diagram,** not on another screen (contiguity).
- **One segment at a time,** paced by the learner (segmenting).
- **Terms before the complex diagram** (pre-training).
- **Explanations come in four depths:** quick refresher, foundational, mechanism deep dive, production application. An expert can skip what is redundant for them (expertise reversal).
- **No learning styles.** The application does not classify learners as "visual" or "verbal". None of the sources supports adapting instruction to such styles, and none is used.

## 8. Transfer

**Evidence.**
- DH21 reports smaller effects for far transfer (d = 0.39) than for near transfer (0.61), and for deep outcomes (0.26) than for surface ones (0.60).
- PR18 shows that transfer from testing depends on how much the practice and the final task share.
- F14 is a meta-analysis of 225 studies of undergraduate STEM courses:
  - active learning raised exam and concept-inventory scores by 0.47 standard deviations;
  - lecturing had about 1.5 times the failure rate;
  - gains were larger on concept inventories than on course exams.

  F14 compares classroom formats. It supports making the learner act rather than listen; it is not a test of self-study software.

**Label.** Research-supported that transfer is harder and smaller than recall. Product adaptation for how this is measured here.

**What the application does.**
- **Evidence dimensions.** The registry records, for each item and concept, which kind of evidence it gives:
  - recognition;
  - recall;
  - mechanism;
  - application;
  - troubleshooting;
  - transfer;
  - communication;
  - retention, derived from delayed attempts and never declared by content.

  These are categories that keep different kinds of evidence apart. They are not calibrated psychological measurements.
- **Transfer items** place the concept in a context different from the one it was taught in. An example is hash partitioning met through a Kafka question after a lesson on hash tables.
- **No inference from recall.** A correct recall is never counted as transfer.

## Evidence rules that follow from the above

These rules are tested in the code. They are product policies, not research findings.

1. **Reading is not evidence.** Opening a lesson, primer or resource produces a learning event and no credit.
2. **Guided and independent stay apart.** Guided practice, hints and worked examples are recorded as assisted.
3. **Same-item repetition is limited.** Repeating the same item within 18 hours of seeing its answer does not count. This rule already exists.
4. **Repetition does not prove depth.** Repeating an easy question cannot establish advanced competence. Evidence is weighted by difficulty and capped per subtopic, as before, and per concept objective.
5. **A correct guess earns a quarter of full credit**, so it is not mistaken for understanding. This rule already exists.
6. **Untested is not failed.** A concept without evidence shows "Not assessed" or "Not enough evidence", never a low score.
7. **Confidence never counts as competence.** Confidence is collected before feedback, and is used for calibration and to prioritise confident mistakes.
8. **Uncertainty is not punished harshly.** A correct answer marked "uncertain" scores 0.75 of full credit, which is well above a guess (0.25). A wrong answer marked "knew it" is the worst outcome for scheduling.

   This still leaves a small incentive to claim "knew it" when unsure. The calibration view (P4.6) is the counterweight: it shows overconfidence as its own outcome. P4.6 also reviews whether concept-level evidence should use confidence at all, beyond telling guesses apart.
9. **No history is invented.** Old attempts are mapped to concepts through documented mappings only. Recognition evidence is never reinterpreted as recall, and transfer or retention is never granted retroactively.

## Evaluating the application itself

The application cannot show that it causes learning. It can help a learner see their own progress honestly. A local-only evaluation view compares the following (planned for P4.6 and P4.9, built in P4.10: "Before and after lessons" on the analytics page, `docs/ALGORITHMS.md` section 21):
- the initial diagnostic, before instruction;
- the immediate post-lesson assessment;
- delayed independent assessment, on different but matched items where they exist;
- transfer task performance.

The view states its limitations on screen:
- matched items still differ in difficulty;
- the learner chooses what to study and when (self-selection);
- prior experience varies;
- repeated exposure inflates scores on familiar items;
- self-assessment is biased;
- retention measurements are incomplete.

No result is described as an improvement caused by the application, and no aggregate is presented as scientific validation. All data stays on the learner's device.

## What is deliberately not done

- No learning-style adaptation.
- No streaks, streak penalties or guilt-inducing messages. Time spent studying is reported as activity, never as learning.
- No single overall "readiness" percentage that hides the kind and amount of evidence.
- No claim that scores predict interview success.
- No AI service generates feedback or explanations at run time.
