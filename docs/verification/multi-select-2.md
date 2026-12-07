# Multi-select batch 2: answer-cue removal

Date: 2026-12-07. Questions in scope: 12 `multi` questions with the worst length ratios in the second part of the table. 11 reworded, 1 left unchanged.

## Method

1. Read each question, its options, rationales, explanation and review record.
2. Checked the cues in `docs/CONTENT_GUIDE.md` ("Answer cues"): length bias, implausible distractors, uneven specificity, grammar cues, unbalanced absolutes, repeated patterns, depth.
3. Shortened correct options to the bare claim and moved justification into the `rationale`.
4. Gave wrong options the same kind of concrete detail, but wrong. Every new technical claim in a wrong option was checked against a fetched primary source (below). A wrong option stays wrong because of its main claim, not because of the added clause.
5. No `answer`, option id, option count or number of correct answers was changed. No `rev` was bumped.
6. Fingerprints recomputed with `npm run content:fingerprint`.

## Sources (fetched 2026-12-07)

| # | Source | Section | Used for |
|---|---|---|---|
| S1 | Spring Framework Javadoc, `TransactionSynchronization` | `afterCommit` | Exception from an after-commit callback is propagated to the caller; transaction already committed; data access there joins the finished transaction; use `PROPAGATION_REQUIRES_NEW` |
| S2 | Spring Framework reference, Transaction-bound events | `@TransactionalEventListener` | `AFTER_COMMIT` is the default phase; no listener call without a transaction unless `fallbackExecution` |
| S3 | Spring Data Commons reference, Publishing Events from Aggregate Roots | whole section | Events are published only from `save`, `saveAll`, `delete`, `deleteAll`, `deleteAllInBatch`, `deleteInBatch` |
| S4 | Spring Data JPA Javadoc, `Specification` | `toPredicate`, `and`, `or`, `not` | A `Specification` builds a `Predicate` from `Root`, `CriteriaQuery`, `CriteriaBuilder` for a WHERE clause; combinators build combinations |
| S5 | Prometheus, Histograms and summaries (practices) | Cumulative buckets; Quantiles are estimated; aggregating | `le` buckets are cumulative; quantiles are estimates; no raw observations kept; `_sum`/`_count` are additive; one series per bucket |
| S6 | Prometheus, Metric types | Histogram | `_count` equals the `le="+Inf"` bucket |
| S7 | Mockito Javadoc, `ArgumentMatchers` | class description | Matchers work for both verification and stubbing; if one argument uses a matcher, all must |
| S8 | Java SE 21 API, `System` | `nanoTime`, `currentTimeMillis` | `nanoTime` is for elapsed time, unrelated to wall-clock time, resolution at least as good as `currentTimeMillis`; `currentTimeMillis` granularity may be tens of ms |
| S9 | JMH sample `JMHSample_12_Forking` | header comment | Profile data from other code in the same JVM mixes into the measurement; forking avoids it |
| S10 | JLS (Java SE 21) | 15.17.2 Division Operator | Integer division rounds toward zero |
| S11 | Principles of Chaos Engineering (principlesofchaos.org) | Steady state; production; blast radius | Hypothesis on measurable output; behaviour depends on environment and traffic, so experiment on production traffic; minimise blast radius; weaknesses found are a target for improvement |

The Spring page S2 does not describe what happens when a listener throws; the claim that an exception cannot undo the commit rests on S1.

## Questions

- **arch-tactical-008.** Cue: correct options carried "because" clauses and examples (198 against 125 characters). Shortened the four correct options (`no-save`, `after-commit`, `lost-writes`, `crash`); the clause for `after-commit` moved to its rationale. Wrong `rollback` now adds "because both run in the transaction that `confirm` opened" (old: bare claim); wrong because the transaction has committed and the exception propagates to the caller (S1). `async` reworded "handed to" to "queued on" the executor, no change of meaning. Status: reviewed, fingerprint recorded, limitation added.
- **arch-boundaries-006.** Cue: correct options listed the supporting evidence. Shortened `pricing-together`, `invoicing-first`, `cart-owner`; evidence moved into rationales. Wrong `catalog-merge` now cites "9 commits touching both" as coupling (exhibit: 9 of 120 to 150 commits, about 6 to 8%); `cache` adds "since the change coupling then no longer matters" (exhibit: 80 to 90% co-change, shared tables); `low-cochange-safe` names "under 10% shared commits" (exhibit: two pairs, 4 and 9 shared commits). Checked against the exhibit arithmetic; no external source applies. Status: reviewed, fingerprint recorded.
- **patterns-behavioral-007.** Cue: correct options longer and with trailing justification. Shortened `compose` and `in-memory` (the "selection belongs in the query" clause moved to the rationale). `criteria` unchanged (checked against S4). Wrong `class-per-combination` adds "so that each combination can be named and tested" (S4: `and`, `or`, `not` build combinations); `equivalent` adds "because both apply the same predicate logic", the claim stays wrong whatever the clause says. The existing absolute "guaranteed" was kept. Status: reviewed, fingerprint recorded.
- **sre-observability-008.** Cue: `le-ratio` and `series-cost` had trailing qualifiers; wrong options were vague. Dropped "with no interpolation error" from `le-ratio` (now in rationale), shortened `series-cost`. Wrong `exact-quantile` now claims the histogram "keeps a sample of the raw observations" (S5: no raw observations, quantiles estimated); `non-cumulative` now adds "so `_count` is the sum of all the `_bucket` series" (S5, S6: buckets are cumulative, `_count` equals `le="+Inf"`). Rationales updated to cite this. Status: reviewed, fingerprint recorded.
- **arch-principles-004.** Cue: all four correct options had extra qualifiers. Shortened them; `rule-of-three` wording made more specific ("whatever business rule each copy represents"). Wording only: this is a design judgement with no primary source, and no new claim was added to a wrong option. A first attempt to extend `free` with "copying it back" was reverted because it would have needed a source. Status: reviewed, fingerprint recorded, limitation says wording only.
- **testing-strategy-007.** Cue: correct options carried consequences. Shortened `no-outcome`, `verify-stubs` (consequence moved to rationale), `name`. Wrong `matcher` now says matchers "work only in `when` stubbing" and `verify` "needs a concrete `Account`" (S7: matchers work in both); `one-assert` adds "each failing for exactly one reason" (same claim, unchanged truth value). Status: reviewed, fingerprint recorded.
- **testing-async-008.** Cue: correct options long; the wrong `nanotime` and `integer-division` options were vague. Shortened `warmup` (detail to rationale), `dead-code`, `noise`. Wrong `nanotime` now says `nanoTime` "returns wall-clock time with about one millisecond of resolution" and `currentTimeMillis` is more precise (S8: opposite on both points); `integer-division` now says `long` division "rounds the figure to whole microseconds" (S10: rounds toward zero to a whole unit, here a nanosecond; the divisor is the loop count); `same-jvm` now says the JIT "has already compiled the shared code paths" (S9). Rationales updated to cite these. Status: reviewed, fingerprint recorded.
- **sre-targets-007.** Cue: correct options carried examples; some wrong options were short. Shortened `hypothesis` and `abort`. Wrong `success-no-findings` adds "because the aim is to demonstrate resilience" (S11: uncovering weaknesses is the target); `staging-enough` now claims "identical code behaves identically under the same injected fault" (S11: behaviour depends on environment and traffic). Status: reviewed, fingerprint recorded.
- **patterns-creational-003.** Cue: correct options had trailing justification. Shortened `immutable` and `cross-field`; wrong options left as they were (already specific). Wording only. Status: reviewed, fingerprint recorded.
- **patterns-applied-003.** Cue: ratio 1.05 but correct options were the longest. Shortened `proxy`, `template`, `factory-bean`, `observer`. Wording only. Status: reviewed, fingerprint recorded.
- **arch-styles-006.** Cue: only the two longest correct options (`context`, `consequences`) were slightly longer than the rest. Trimmed both. Wording only. Status: reviewed, fingerprint recorded.

## Left unchanged

- **leadership-collab-004:** ratio 0.94, the longest option is wrong, correct options are not longer. The weak distractor (`hide-risks`) is clumsy, but any more plausible rewording ("keep the proposal short by leaving risks for the meeting") would be arguable, and there is no primary source for this guidance. No edit, no fingerprint change.

## Correct options that stay longer

- **arch-tactical-008, testing-async-008, arch-boundaries-006, sre-observability-008:** correct options are still a little longer than the average wrong option because the claim itself needs the mechanism (a phase, a metric name, an exhibit reference). Further trimming would drop content the claim needs.
- **arch-principles-004, patterns-applied-003, arch-styles-006:** differences are now small; the wrong options were not padded.

## Not verified

- The claim in `arch-tactical-008` `lost-writes` that data access joins the finished transaction rests on S1 only; S2 gives no guidance on this.
- The DRY, rule-of-three, ADR and builder questions are design judgement; no primary source was fetched because no new factual claim was added.

## Coordinator check

The coordinating reviewer read the `TransactionSynchronization.afterCommit()` Javadoc (Spring Framework 7.1.0 API). It says:
- data access triggered there still participates in the original, already committed transaction;
- `PROPAGATION_REQUIRES_NEW` must be used for any transactional work called from there;
- a `RuntimeException` thrown there propagates to the caller.

This supports the reworded options of `arch-tactical-008`: the listener's save is not committed without `REQUIRES_NEW`, and the confirmation is not rolled back. The question is accepted as `reviewed`.
