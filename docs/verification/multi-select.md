# Multiple-choice answer cues: summary

Date: 2026-12-07. Scope: all 71 multiple-choice (`multi`) questions. The work ran in two passes:

- [multi-select-1.md](multi-select-1.md) covers 59 questions.
- [multi-select-2.md](multi-select-2.md) covers 12 questions.

## What was done

- **The cues addressed:**
  - correct options longer than wrong ones;
  - distractors nobody would pick;
  - uneven specificity;
  - grammar cues;
  - repeated patterns.
- **How they were addressed:**
  - Correct options now state the claim, and their justification moved into the option's `rationale`.
  - Wrong options received the same kind of specific detail, and that detail is wrong.
  - Options were not padded or cut to reach a number. Where a correct option needs its qualifier to be true, it kept it.
- **Questions changed:**
  - 56 of the 71 questions were reworded: 45 in the first pass and 11 in the second.
  - 15 were left alone, because they had no length cue or their options could not change without changing their meaning.
- **Evidence:**
  - First pass: an independent second agent checked every reworded option against primary sources, with sections recorded. It restored three options whose new wording was too strong or not clearly wrong, and fixed three more.
  - The coordinator restored one further option, `java-runtime-002` `jit`, because its new wording rested only on a search-result excerpt.
  - Second pass: new technical claims were checked against fetched sources while editing.
- **Keys:** no answer key, option id or option count changed, and no `rev` was bumped. Learners' stored answers keep their meaning.
- **Review records:**
  - Every changed question that was `reviewed` keeps that status, with a fingerprint and a limitation that names the sources.
  - No question became `verified`.

## Before and after

The figures come from the coverage report (`docs/COVERAGE.md`, "Answer cues") and from the same measurement script.

| Measure | Before | After | Neutral |
|---|---|---|---|
| Correct options longer on average than wrong ones | 79% (56 of 71) | 32% (23 of 71) | about 50% |
| Median of mean correct length / mean wrong length | 1.15 | 0.95 | 1.00 |
| Questions where the longest option is correct | 57 of 71 | 27 of 71 | about 36 |
| Questions where the shortest option is wrong | 50 of 71 | 24 of 71 | about 35 |
| Wrong options with an absolute word (multiple choice) | 25% (54 of 216) | 27% (58 of 216) | equal to correct |
| Correct options with an absolute word (multiple choice) | 24% (52 of 217) | 24% (52 of 217) | equal to wrong |

## How to read these figures

- **The figures measure surface cues, not quality.** A value near neutral does not show that a question is good. A value away from neutral is acceptable when the content needs it.
- **Before:** a learner who picked the longest options would have been right far more often than chance. That cue is gone.
- **After:** the figures sit slightly on the other side of neutral.
  - The longest option is correct in 27 questions, where about 36 would be expected by chance.
  - The shortest option is wrong in 24, where about 35 would be expected.

  A learner who preferred short options would gain a little. The effect is smaller than the original bias, and the median ratio of 0.95 is close to neutral.
- **Not fixed by padding:** this reverse tendency was not "fixed" by padding. It should be checked again whenever these questions are next edited.
- **Absolute words:** they remain balanced between right and wrong options, so they teach nothing.
- **Remaining cue:** some wrong options still carry a "because ..." clause that the correct options lack, for example in `collections-map-003`, `java-contracts-002` and `spring-jpa-009`. The clause is where the misconception is stated, so it was kept.
