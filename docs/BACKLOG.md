# Backlog

Work that is known and deliberately not done, collected at the end of Part 5.1 (2026-12-08)
and reconciled with Part 6 at release `v3.0.0` (2026-12-11).
None of it is a release requirement. An item enters a part only when that part's specification
selects it; this list does not schedule anything. Priorities are editorial judgements:

- **High:** fixes a known gap in what the Academy already claims to teach or check.
- **Medium:** broadens coverage or removes friction that the usability inspection found.
- **Low:** polish, or large work whose value depends on a decision not yet taken.

## Content

| Item                                                                                                                   | Educational value                                                                                       | Priority | Depends on                                                                |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------- |
| Enrich the other 12 design scenarios (Studio register, capacity, workflows, decisions, failure reasoning, review)      | The four enriched pilots teach requirement and trade-off reasoning that the other 12 only prompt for    | Medium   | Studio contract (unchanged); a separate review per scenario               |
| Enrich the other 6 incidents (evidence workbench, notebook, verification, postmortem)                                  | Same as above for diagnosis and recovery                                                                | Medium   | Incident Lab contract (unchanged)                                         |
| Foundations gaps: 15 of 269 topics are not yet taught and assessed, and 12 are marked deferred (`docs/FOUNDATIONS.md`) | Completes the foundations map; the largest groups are in computer architecture and software engineering | Medium   | None; each topic needs a concept, a lesson or primer and mapped questions |
| Map more items to concepts: 583 of 850 assessable items are mapped                                                     | More concept evidence from existing practice, without new questions                                     | Medium   | Registry review; mapping must name the real objective and dimensions      |
| New question banks                                                                                                     | More practice; the bank is already above its 640-item target (821)                                      | Low      | Coverage analysis by concept rather than by module                        |
| Human review of content                                                                                                | The only way to move items beyond `reviewed`; every review so far was by models                         | High     | A reviewer; a process for recording `by: human`                           |

## Visualizers

| Item                                                                                                                                 | Educational value                                                          | Priority | Depends on                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------- |
| The 16 further visualizer candidates in the Part 5 specification                                                                     | Each would show one more mechanism step by step                            | Low      | The visualizer contract (unchanged); one at a time, each with experiments where feasible |
| Kafka: transactions and `read_committed`, cooperative rebalancing, static membership (not modelled or not run, `experiments/kafka/`) | Closes the gap between the delivery visualizer and exactly-once processing | Medium   | A Kafka experiment environment (as in `experiments/kafka/`)                              |
| Outbox: the dual-write scenarios against a real broker                                                                               | Shows the failure the outbox prevents on real software                     | Low      | A broker in the experiment environment                                                   |
| Process memory: Linux RSS and container limits, JIT liveness                                                                         | Removes the Windows-only measurement caveat                                | Low      | A Linux machine or container with a JDK                                                  |
| Request lifecycle: TCP handshake, DNS and pool timing measured, HTTP/2                                                               | Measures the parts now taken from RFCs                                     | Low      | A network emulator (`tc netem`)                                                          |

## Usability and accessibility

| Item                                                                                                  | Educational value                                                         | Priority | Depends on                                                     |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------- | -------------------------------------------------------------- |
| A screen-reader pass (NVDA or VoiceOver) over the main journeys                                       | Verifies what axe-core cannot; required for a credible WCAG claim         | High     | A person with assistive technology; not available to Part 5.1  |
| Real Windows high-contrast themes, real browser zoom and touch devices                                | Same; forced colours were only emulated                                   | High     | Real devices                                                   |
| Ten cosmetic findings (U2, U4, U7, U8, U9, U11, U12, U14, U19, U22 in `docs/USABILITY_INSPECTION.md`) | Small reductions in friction                                              | Low      | None                                                           |
| One wording pass over navigation labels and headings (sentence case, one name per page)               | Consistency (U19)                                                         | Low      | None                                                           |
| A lighter first visit to Today than the eight-field setup                                             | Lowers the cost of starting a plan                                        | Medium   | Daily plan rules (`docs/ALGORITHMS.md`, section 16)            |
| A study with learners                                                                                 | The inspection was by a model; only learners can show where they struggle | Medium   | Participants and consent; no tracking may be added to the site |

## Platform and performance

| Item                                                                                                                             | Educational value                                                                        | Priority | Depends on                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------- |
| Load full content per module, so an item opened in the first seconds on a slow connection does not wait for all of it            | Faster first question on slow networks (the remaining P5.1.1 trade-off)                  | Medium   | Content repository split; most pages read one index (`docs/PART5_1_PLAN.md`, P5.1.1 decisions) |
| A test of a real update between two deployed builds in a browser                                                                 | Confirms the offline worker's update behaviour end to end; it is tested in isolation now | Medium   | Two deployable builds in CI                                                                    |
| Safari in the automated suite, and Firefox beyond the security and isolation checks (which run in Firefox since Part 6.1) | Coverage beyond Chromium | Medium | Playwright browsers in CI |

## Cloud sync (from Part 6.1)

| Item | Educational value | Priority | Depends on |
| --- | --- | --- | --- |
| Configure and verify production sync (Supabase project, GitHub OAuth app, repository variables, two-device check) | Makes the implemented sync available to learners | High | The owner's accounts and decisions (`docs/CLOUD_SYNC_SETUP.md`) |
| Proactive snapshot-size warning: tell the learner when the cloud snapshot nears 5 MiB (for example at 80 %), with its size and the export option, before sync stops | Avoids a surprise stop for heavy learners; the 5 MiB limit was accepted for v3.1.0 | Medium | The engine already computes `envelopeBytes`; Settings card text |
| Browser tests for the sync scenarios not yet covered end to end: H (authentication expiry and re-authentication), both devices offline (B), D, E, user switching (G), backup preview and restore (L) | Closes the gaps listed in `docs/PART6_1_REPORT.md` | Medium | The local-stack e2e harness (`tests/e2e/sync.spec.ts`) |
| Deferred: compressed envelope or incremental sync, to lift the 5 MiB limit | Heavy learners keep syncing | Deferred | An owner decision; changes the cloud format and server checks |
| Confirm GitHub's default OAuth scopes on the real consent screen | Accurate privacy text | Medium | The production OAuth app |
| A browser test of the real GitHub sign-in redirect | Covers PKCE end to end; the tests now inject a session | Low | A test OAuth app and account |
| An independent human security review of the sync implementation | Only AI models and automated tests reviewed it | Medium | A reviewer |
| Multi-device end-to-end tests in Firefox | They run in Chromium; Firefox runs the isolation checks | Low | CI time |

## Engineering projects and specializations (from Part 6)

| Item                                                                                                                         | Educational value                                                         | Priority | Depends on                                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------- | -------------------------------------------------------------- |
| Projects deferred by the Part 6 specification (section 47): HashMap, authentication service, idempotency service, job orchestrator, double-entry ledger, vessel tracking, earth-observation processing, CDC outbox | More systems to build; each extends a track that now relies on question practice | Medium   | The project contract (`docs/PROJECTS_ARCHITECTURE.md`); one project at a time, verified like the six |
| Lessons for topics that the tracks practise only through questions: Spring transactions, Hibernate, JVM tuning, asyncio, MVCC, replication and consensus details, DDD, hexagonal architecture, tracing, timetabling | The tracks state these gaps; lessons would teach what is now only tested | High     | Registry concepts and lessons, reviewed as usual |
| A long-form writing exercise for Staff communication                                                                         | The Staff extension has no way to practise written decisions beyond ADRs  | Medium   | A self-assessed writing format with a rubric                   |
| A re-review of the specialization fixes                                                                                      | The fixes after the two model reviews were checked only by the validator  | Medium   | A further review pass                                          |
| Project experiments on more than one machine and platform (macOS, other Linux distributions)                                | The quoted figures are one run on one machine                             | Low      | Access to other platforms                                      |
| Whether `foundations: include` should reserve a place in the daily plan (open since P6.6)                                    | Foundation activities can be crowded out by new concepts                  | Low      | A planner decision (`docs/ALGORITHMS.md`, section 16)          |
| Cloud and Kubernetes challenges, multi-language versions of projects, benchmark tooling                                       | Deferred by the Part 6 specification                                      | Low      | Later specifications                                           |

## Resolved in Part 6

- **Engineering projects** (previously out of scope): six projects with verified reference
  implementations (`docs/PART6_REPORT.md`).
- **Specialisation tracks** (previously out of scope): ten tracks and the Staff engineering
  extension.
- **Design and incident confidence:** attempts record the confidence chosen before the
  reveal or the debrief, from data version 5 (P6.1; `docs/ALGORITHMS.md`, section 4).
- **Licensing of `public/`:** classified as software (MIT) in `LICENSE-CONTENT.md`, together
  with `projects/` (P6.2).

## Out of scope for the Academy as it stands

These are excluded by the current constraints, not merely deferred. Each would need an explicit
decision and its own specification.

| Item                             | Why it is out of scope                                                                 | Depends on                                             |
| -------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Cloud development environments   | No backend or paid services                                                            | A change of constraints                                |
| Java execution in the browser    | Not provided; Java snippets are verified outside the site (`npm run content:snippets`) | A change of constraints; a JVM in WebAssembly is large |
| External AI grading              | No external AI dependency; "Copy for AI review" leaves the choice to the learner       | A change of constraints                                |
| Other sync providers, end-to-end encryption, realtime collaboration | Deferred by the Part 6.1 specification | Its own specification |
