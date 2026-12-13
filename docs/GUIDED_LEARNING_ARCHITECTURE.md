# Guided learning architecture

Part 8.2. How the guided experience is put together: a presentation layer over the engines the Academy already
had. It adds no recommender, no data format and no event type. The plan and the decisions behind it are in
`docs/PART8_2_PLAN.md`; what was built and verified is in `docs/PART8_2_REPORT.md`.

## Principles

- **One engine for each decision.** What to study today comes from `planForDay`. A concept's state comes from
  `conceptState`, and its next action from `conceptActions`. Evidence comes from `derive` and the analytics
  selectors. The guided layer chooses how to show these results. It never reorders or reinterprets them.
- **Declared relations only.** Next steps, journeys and discovery facets come from relations the content
  declares: assessments, prerequisites, lesson objectives, resources and estimates. When none applies, the page
  says so rather than guessing.
- **Counts, not scores.** Activity is labelled as effort. Only independent answers are presented as evidence.
  There is no readiness figure and no percentage that was not already shown elsewhere.
- **Presentation preferences stay on the device.** They are stored in `localStorage`. They are never synced or
  exported, and never written to the learner's record.
- **Nothing is sent.** "Copy for my Coach" builds text that the learner previews and copies. The Academy makes no
  request to an AI provider.

## Layers

| Layer              | Files                                                                                                                                   | Role                                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Device preferences | `src/app/navMode.ts`, `src/app/onboardingFlag.ts`, `src/app/focusLayout.ts`                                                             | `sba-nav-mode` (guided or explore), `sba-guided-offer`, `sba-onboarding`, `sba-focus`; each read with `useSyncExternalStore` |
| Navigation         | `src/app/nav.ts` (`GUIDED_NAV`), `src/app/Shell.tsx`, `src/domain/guided/hubs.ts` (`hubFor`)                                            | Six hubs; every existing route belongs to one hub for highlighting. The full menu is unchanged                               |
| Start page         | `src/app/StartPage.tsx`, `src/features/guided/HomePage.tsx`                                                                             | The guided Home or the Dashboard, by preference; `/home` and `/dashboard` reach each one directly                            |
| Continue           | `src/domain/guided/continue.ts` (`unfinishedWork`, `sessionRoute`)                                                                      | Unfinished sessions, lessons, designs and projects from the learner's record, most recent first                              |
| Onboarding         | `src/domain/guided/onboarding.ts`, `src/features/guided/GetStartedPage.tsx`                                                             | Offered only to a new profile. It writes `settings.plan` once and never overwrites an existing plan                          |
| Continuity         | `src/domain/guided/next.ts`, `src/features/lessons/LessonEnd.tsx`, `src/ui/question/StudyWhy.tsx`, `src/features/code/ExerciseNext.tsx` | Next steps after a lesson, a wrong answer or an exercise; `withFromToday` and Back to Today                                  |
| Journeys           | `src/domain/guided/journey.ts`, `src/features/concepts/JourneyCard.tsx`                                                                 | A concept's steps, in the method's order, with the status the learner's own record gives                                     |
| Focused study      | `src/features/guided/StudyBar.tsx`, the focus branch in `Shell.tsx`                                                                     | Where the learner is, Exit, Back to Today and Focus; lesson resume in `LessonPage.tsx`                                       |
| My Progress        | `src/domain/guided/progress.ts`, `src/features/guided/ProgressCounts.tsx`                                                               | Eight counts, each taken from an existing calculation                                                                        |
| Discovery          | `src/app/search.ts`, `src/features/search/SearchPage.tsx`                                                                               | The one search index, with concept, technology, minutes and intent facets                                                    |
| Coach handoff      | `src/domain/guided/handoff.ts`, `src/ui/CopyForCoach.tsx`, `src/ui/academyLink.ts`                                                      | Requests with a resource id and an Academy link, a preview and a copy                                                        |

## Data and contracts

- **`DATA_VERSION` stays 5.** No type was added to `LearningEvent`, and no field was added to the synchronized
  snapshot. The only setting the guided layer writes is `settings.plan`, which already existed. The getting-started
  guide writes it once, for a new profile with no plan, through the same `updateSettings` that the Today page uses.
- **URLs.** Every existing route still works. The new routes are `/home`, `/dashboard`, `/learn`, `/practise`,
  `/assess`, `/progress` and `/get-started`. The query parameter `from=today` marks an activity started from the
  plan. It has no effect other than offering Back to Today. Links without it work as before.
- **MCP and the coach context.** Unchanged. `COACHING_PROTOCOL.md` now names the menu entries; its evidence and
  spoiler rules, and the connector's guide (`GUIDE_VERSION` 3), are unchanged.
- **Export, import and sync.** Unchanged. The device preferences are not part of any of them.

## Flows

### Start of a study day (guided)

1. The Home shows one Continue item:
   1. the most recent unfinished work ("Resume");
   2. otherwise the next activity in today's plan ("Start" or "Continue"), through `/plan?start=<key>`, so that the
      Today page and the Home start activities in one place;
   3. otherwise "Set up your plan". For a new profile this leads to the guide, and for anyone else to the full form.
2. `useStartActivity` opens the activity with `from=today`. Sessions keep `from=today` into their report. Lessons
   keep it across their steps.
3. At the end, the report or the lesson-end panel offers Back to Today.

### After an activity

- **Lesson:** once the last step is done or skipped, `LessonEnd` lists at most three next steps:
  applications of the lesson's concepts (exercises, designs or incidents declared as their assessments), then a
  lesson that builds on them.
- **Wrong answer:** `StudyWhy` lists where the concepts assessed by the question are explained. Concepts explained
  in the same place share one link.
- **Code Lab exercise:** `ExerciseNext` lists other exercises on the same concepts, and the concept page.
- **Visualizer:** one practice session with all of the visualizer's check questions.

### A concept's journey

`conceptJourney` returns up to seven steps:

1. prerequisites;
2. explanation;
3. worked example;
4. guided practice;
5. application;
6. independent retrieval;
7. delayed check.

A step without a resource is left out. Status comes from `conceptState`, from read or skipped lesson segments
(events) and from attempted items. The concept's first suggested action is still the next step.

## Invariants the tests hold

| Invariant                                                                            | Test                                                                   |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Every next step and journey link opens something that exists                         | `tests/unit/guidedNext.test.ts`                                        |
| No duplicate link in a list of next steps                                            | `tests/unit/guidedNext.test.ts`                                        |
| Onboarding never overwrites a plan and never sets a target role                      | `tests/unit/onboarding.test.ts`, journeys A and B                      |
| An existing learner keeps the full menu and their plan, and is not sent to the guide | `tests/integration/guidedNav.test.tsx`, journey O                      |
| Exit submits nothing; a session stays active                                         | `tests/integration/focus.test.tsx`                                     |
| My Progress shows counts, never a percentage                                         | `tests/unit/discovery.test.ts`, `tests/integration/discovery.test.tsx` |
| An interview request carries no answer, explanation or model answer                  | `tests/unit/handoff.test.ts`                                           |
| Copy for my Coach makes no network request and says "copied", never "sent"           | `tests/integration/copyForCoach.test.tsx`                              |
| The guided pages, the focus layout and the search page pass axe in both themes       | `tests/e2e/accessibility.spec.ts`                                      |
| The acceptance journeys A–I, K, M, N and O                                           | `tests/e2e/journeys.spec.ts`                                           |

## Extending it

- **A new kind of resource.** Give it a route in `resourceRoute`, a hub in `hubFor`, and an intent in
  `INTENT_OF_KIND` if it appears in search.
- **A new next step.** Add it in `next.ts` and derive it from a declared relation. Add a case to
  `guidedNext.test.ts` that checks the step resolves.
- **A new count in My Progress.** Take it from an existing calculation and say in the sentence what it rests on.
  Do not add a percentage.
