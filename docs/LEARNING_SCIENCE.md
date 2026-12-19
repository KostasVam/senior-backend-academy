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

**Sources added in Part 9A** (assessment and evidence). Bibliographic details checked against Crossref and OpenAlex records on 2026-12-19. "Abstract" means the abstract only was read, reconstructed from the OpenAlex index, so wording is paraphrased, not quoted. Two records had no abstract; they are listed for completeness and no claim below rests on them.

| # | Source | Read |
|---|---|---|
| RK06 | Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. *Psychological Science*, 17(3), 249–255. https://doi.org/10.1111/j.1467-9280.2006.01693.x | Abstract |
| BW98 | Black, P., & Wiliam, D. (1998). Assessment and classroom learning. *Assessment in Education: Principles, Policy & Practice*, 5(1), 7–74. https://doi.org/10.1080/0969595980050102 | Abstract |
| M95 | Messick, S. (1995). Validity of psychological assessment: Validation of inferences from persons' responses and performances as scientific inquiry into score meaning. *American Psychologist*, 50(9), 741–749. https://doi.org/10.1037/0003-066X.50.9.741 | Abstract |
| K13 | Kane, M. T. (2013). Validating the interpretations and uses of test scores. *Journal of Educational Measurement*, 50(1), 1–73. https://doi.org/10.1111/jedm.12000 | Abstract |
| BC02 | Barnett, S. M., & Ceci, S. J. (2002). When and where do we apply what we learn? A taxonomy for far transfer. *Psychological Bulletin*, 128(4), 612–637. https://doi.org/10.1037/0033-2909.128.4.612 | Abstract |
| S08 | Shute, V. J. (2008). Focus on formative feedback. *Review of Educational Research*, 78(1), 153–189. https://doi.org/10.3102/0034654307313795 | Abstract |
| BAC15 | Brown, G. T. L., Andrade, H. L., & Chen, F. (2015). Accuracy in student self-assessment: Directions and cautions for research. *Assessment in Education: Principles, Policy & Practice*, 22(4), 444–457. https://doi.org/10.1080/0969594X.2014.996523 | Abstract |
| BKR07 | Butler, A. C., Karpicke, J. D., & Roediger, H. L. (2007). The effect of type and timing of feedback on learning from multiple-choice tests. *Journal of Experimental Psychology: Applied*, 13(4), 273–281. https://doi.org/10.1037/1076-898X.13.4.273 | Abstract |
| BKR08 | Butler, A. C., Karpicke, J. D., & Roediger, H. L. (2008). Correcting a metacognitive error: Feedback increases retention of low-confidence correct responses. *Journal of Experimental Psychology: Learning, Memory, and Cognition*, 34(4), 918–928. https://doi.org/10.1037/0278-7393.34.4.918 | Abstract |
| BM01 | Butterfield, B., & Metcalfe, J. (2001). Errors committed with high confidence are hypercorrected. *Journal of Experimental Psychology: Learning, Memory, and Cognition*, 27(6), 1491–1494. https://doi.org/10.1037/0278-7393.27.6.1491 | Abstract |
| DR12 | Dunlosky, J., & Rawson, K. A. (2012). *Learning and Instruction*, 22(4), 271–280 (online 2011). | Metadata only; not used |
| MRM07 | McDaniel, M. A., Roediger, H. L., & McDermott, K. B. (2007). Generalizing test-enhanced learning from the laboratory to the classroom. *Psychonomic Bulletin & Review*, 14(2), 200–206. | Metadata only; not used |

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
  - elaborated retrieval practice;
  - performance on the initial test.

  Transfer is weakest to rearranged stimulus-response items, to untested material seen during initial study and to problems involving worked examples; it is greatest across test formats and to application and inference questions. Corrected for publication bias, the moderator effects change little but the intercept predictions are "substantially reduced", often indicating no positive transfer when none of the moderators is present. (Re-checked against the abstract on 2026-12-19, P9A.13; an earlier version of this paragraph named "elaborative feedback" as a moderator and said the intercept falls to about zero, which the abstract does not say.)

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
- **Item intervals (`SRS` in `src/domain/constants.ts`):** 1 day, then 3, then the previous interval times the item's ease (2.5 to start, kept between 1.3 and 2.8), capped at 60 days. A lapse returns to 1 day and a correct guess to 2; intervals of 4 days or more get a deterministic ±10% fuzz; before an interview date an interval is capped at half the days remaining. These numbers are product heuristics, not research results. (Corrected in P9A.13: an earlier version described a 1, 3, 7, 14, 30 ladder that the scheduler does not use.)
- **Concept intervals (`RETENTION_GAP_MS`, `REVIEW_AFTER_MS`, `REVIEW_AFTER_RETAINED_MS`):** a delayed check is meaningful 7 days after a concept is demonstrated; a demonstrated concept needs review after 21 days without a correct answer, a retained one after 56. Also heuristics (section 9).

## 3. Worked examples and guidance fading

**Evidence.** S19 reviews:
- **the worked-example effect:** for novices, studying worked solutions can help more than solving equivalent problems;
- **the completion-problem effect:** first proposed for introductory computer programming, where learners finish partially written programs;
- **the guidance-fading effect:** worked examples should be "faded out and replaced by problems" as expertise grows, because they then become redundant.

The effects are shown mainly for novices and for material with high element interactivity. PR18 adds that transfer from testing is weakest to problems involving worked examples. We read this as an argument for real problem-solving after examples rather than for more examples; that reading is ours, not PR18's.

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

**Evidence.** W20 (435 studies, 994 effects; figures re-checked against the full text on 2026-12-19) finds a medium overall effect, d = 0.48 after outlier removal. The heterogeneity is very high (I² about 83%), and the authors conclude that feedback "cannot be understood as a single consistent form of treatment". The type of feedback matters most:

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
- **"I knew it" and wrong.** A confident wrong answer is treated as the strongest signal of a misconception. This is already in the scheduler and the roadmap. BM01 found that errors made with high confidence are *more* likely to be corrected after feedback (hypercorrection), and BKR08 that feedback also helps correct answers given with low confidence. So a confident mistake is a reason to give feedback and check again, not proof of a lasting misconception; calling it a misconception is a product label (section 9).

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
- **A coarse tag, not a taxonomy.** BC02 describes far transfer along several content and context dimensions. The single *transfer* tag here does not say how far a transfer item is along any of them; it only marks that the context differs from the one taught.

## 9. Assessment evidence (Part 9A)

Part 9A asked what the Academy may conclude from an answer. The framing is validity in the sense of M95 and K13: a state such as "Demonstrated" is an *interpretation* of answers, and it is only as good as the argument from the answers to the interpretation. K13's argument-based approach asks that the interpretation be stated and its weakest inferences checked. The interpretation here is narrow on purpose: "on the questions the curriculum maps to this concept, your own recent answers were correct in the ways listed". It is not a claim about competence at work.

BW98 and S08 support assessment used *formatively*, to decide what to study next and to give feedback, which is how the states are used: they choose suggestions; they gate nothing. No policy below is a research finding. Each is a product rule, and the numbers are heuristics. The rules themselves are specified in `LEARNING_EVIDENCE_MODEL.md` and `ALGORITHMS.md`.

### 9.1 Independent answers only

- **Problem.** A hint, guided practice, starting hypotheses or a retry minutes after seeing the answer make a correct answer easier without showing that the learner can do it alone.
- **Rule.** Such answers are *assisted* and never demonstrate a concept: a hint, guided practice or guided Studio work, an incident's starting hypotheses, a repeat within 18 hours of feedback on the same item, and Code Lab code identical to an earlier passing submission. They keep their practice score and review schedule.
- **Evidence.** RK06 and D13: retrieval from memory is what testing strengthens, which supports separating it from supported performance. BKR07: delayed feedback led to better final performance than immediate feedback in that study, a reminder that what happens soon after feedback is not the same as later recall.
- **Uncertainty.** 18 hours is a heuristic. Outside help (a search, a colleague, an AI assistant) is not detected and never claimed to be.
- **Failure modes.** A learner who looks the answer up elsewhere is counted as independent. A learner who truly knows the answer but checks a hint loses that evidence.
- **Empirical test.** On the learner's own data: compare later independent accuracy on items answered first with and without a hint; if hinted correct answers predict later independent success as well as unhinted ones, the rule is too strict.

### 9.2 Method: who judged the answer

- **Problem.** A rubric the learner ticks, a design score that is 60% self-assessment and an incident score that rewards a good mitigation are different kinds of evidence from an automatically graded answer.
- **Rule.** Only automatic answers (fully correct; partial credit does not count) and exercises whose tests pass can satisfy "graded automatically". Self-assessed answers and designs count as the learner's judgement; design overrides count as failed checks; an incident counts for its diagnosis only, with at least half of its key evidence collected.
- **Evidence.** BAC15 reviews self-assessment accuracy and cautions that it varies with the learner, the task and the conditions, which is why self-assessed evidence is capped (85%) and kept apart instead of trusted or discarded.
- **Uncertainty.** "Half of the key evidence" and the 85% cap are heuristics. Partial credit is excluded because a distractor chosen with the right options can be a misconception; this may be harsh on multi-select items with one slip.
- **Failure modes.** A generous self-grader can still accumulate self-assessed evidence; it is labelled, and it cannot replace the automatic condition where an automatic item exists.
- **Empirical test.** Compare self-graded success with later automatic success on the same objective.

### 9.3 Objectives, and the latest answer on each

- **Problem.** Two correct answers on one objective said nothing about a concept's other essential objectives; and a correct answer given once cancelled a later wrong one.
- **Rule.** Every essential objective that has an item needs a correct *latest* independent answer. An objective without an item is a curriculum limitation, shown, and not required.
- **Evidence.** None specific: this follows from treating objectives as the content of the interpretation (K13). It depends entirely on the mappings being right (`ASSESSMENT_COVERAGE_REPORT.md` §5).
- **Uncertainty.** 153 essential objectives have one item, so one answer shows the objective, and a delayed check cannot use a new item on it.
- **Failure modes.** A weak mapping makes the rule check the wrong thing; a wrong one was found and removed in P9A.13.
- **Empirical test.** For objectives with two or more items, the agreement between them on the same learner.

### 9.4 Demonstrated: two items, beyond recognition, automatic where possible

- **Problem.** One correct answer, or only recognising an option, is thin evidence.
- **Rule.** The latest answer correct; correct answers on two distinct items; one mapped beyond recognition; one graded automatically where the concept has such an item.
- **Evidence.** PR18: transfer depends on how much practice and test share; one item shares everything with itself. Two items is a heuristic.
- **Uncertainty and failure modes.** "Beyond recognition" is a content tag on the mapping, not the question format: a true/false item tagged *mechanism* counts (15 true/false and 22 matching items are sole items on essential objectives).
- **Empirical test.** Retention rates of concepts demonstrated with recognition-tagged items against those with recall or application items.

### 9.5 Retention and review

- **Problem.** A correct answer a week after the first correct answer was called "retained" even when the concept had been shown only the day before, or minutes after a wrong answer.
- **Rule.** Retention is a correct independent answer on a question not seen before, at least 7 days after the concept was demonstrated, counted again from the last time it was shown after a wrong answer, and not within 18 hours of studying its lesson. Review after 21 days without a correct answer, 56 once retained.
- **Evidence.** C06 and RK06 support spacing and delayed tests; neither gives these intervals for conceptual material (section 2). A familiar question is excluded because a correct answer may show memory of that question.
- **Uncertainty and failure modes.** Retained rests on one delayed answer of any kind, recognition included; an answer on a familiar item still resets the review clock; the study window sees lesson events only, not flashcards. Items of one concept are not parallel forms of equal difficulty.
- **Empirical test.** The share of retained concepts still answered correctly at the next review, against demonstrated-only concepts.

### 9.6 Confident mistakes

- **Problem.** Four different definitions of a confident mistake disagreed.
- **Rule.** One definition: an independent wrong answer given with "I knew it", on an item not graded by the learner. An answer graded right is never one. It is resolved when the latest independent answer on that question is correct.
- **Evidence.** BM01 (hypercorrection) and BKR08: confidence changes how feedback is used; it does not show a stable misconception.
- **Uncertainty and failure modes.** A same-item retry a day later resolves it, which may show memory of the feedback rather than a corrected idea.
- **Empirical test.** Whether resolved confident mistakes recur on other items of the same objective.

### 9.7 Diagnostic conclusions

- **Problem.** "No gaps found" after one or two questions.
- **Rule.** Fewer than 3 answers in a group are "too few to tell"; skipped questions are not gaps; a focused follow-up is optional.
- **Evidence.** None for 3: a heuristic. With a few questions per module, the report is a map of where to look (BW98: assessment to decide next steps), not a verdict.
- **Empirical test.** How often a group with "no gap seen" shows a gap in the follow-up.

### 9.8 How this was reviewed

This document was reviewed in P9A.13 by an AI reviewer agent, not by a human. It was given the code and this document, asked for counterexamples and unsupported claims, and checked citations against Crossref, OpenAlex and Europe PMC records. It found the lapse defect fixed in 9.3 and 9.5, the ladder mismatch in section 2 and the citation details corrected in sections 1 and 3, and it raised the limitations listed above, which are recorded rather than fixed. It could not judge the curriculum's content, and no learning outcome has been measured.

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
