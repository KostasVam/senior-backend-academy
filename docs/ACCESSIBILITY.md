# Accessibility

The target is WCAG 2.2 level AA. This file says what is checked automatically, what was
built for it, and what still needs a person to check.

## Checked automatically

`tests/e2e/accessibility.spec.ts` runs axe-core (WCAG 2.0, 2.1 and 2.2, levels A and AA) on the
production build:

- pages: dashboard, Today, Foundations, the concept list and concept pages in several views
  (including the connections graph), search, a comparison, two knowledge paths, the visualizer
  list and all 12 visualizers, the System Design Studio list and every stage of a scenario,
  the incident list and two incidents, the lesson list, two lesson steps, a session report,
  Analytics, Bookmarks, a question page and Settings;
- both themes;
- learner data imported from `tests/fixtures/exports/v2.json`, so states, summaries and charts
  with content are checked as well as empty ones.

The test fails on any violation. Automated checks find only part of the problems a page can
have. They cannot judge whether a text alternative is useful, whether reading order makes sense,
or how a screen reader announces a change.

## What the app does

- **Landmarks and headings:** one `main` landmark. Sidebars are named (`Lesson outline`).
  Navigation groups are labelled by their headings. Cards and charts take a heading level that
  fits the page they are on, so headings do not skip a level.
- **Keyboard:**
  - every control is a native button, link or form field;
  - a skip link leads to the content, and focus moves to the content after each navigation;
  - `G` then a letter opens a page; each navigation link gives its keys as a tooltip, which is
    also the link's accessible description;
  - the arrow keys move between lesson steps;
  - questions have their own shortcuts, such as `B` to bookmark.
- **Charts:** hand-written SVG with a "Show as table" alternative. Every value is in text; colour
  is never the only carrier of meaning.
- **Diagrams in lessons:** each has a stated purpose and a full text description.
- **States:** concept and mastery states are words in badges, not colours alone. Untested reads
  "not assessed", never as a failure.
- **Motion:** transitions and animations are cut to near zero under `prefers-reduced-motion`.
- **Targets:** text links listed one per line are spaced so that each meets the 24 px target
  spacing of WCAG 2.2.
- **Label in name:** a control with a longer accessible name keeps its visible text at the start,
  for example "Check again: Hash tables".

## Fixed in Part 4 (P4.9)

| Problem                                            | Where                              | Fix                                                                                           |
| -------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------- |
| A second `main` landmark nested in the shell's     | Lesson page                        | The lesson body is a plain container.                                                         |
| Two unnamed `complementary` landmarks              | Lesson page                        | The lesson sidebar is named "Lesson outline".                                                 |
| Listed links below the target spacing              | Concept page, "Learn and practise" | Items are spaced.                                                                             |
| Accessible name not starting with the visible text | Foundations, "Check again"         | The name is "Check again: concept".                                                           |
| Page shortcuts only discoverable by trial          | Navigation                         | Each link gives its `G` shortcut as a tooltip and accessible description.                     |
| Heading level skipped (h1 to h3)                   | Analytics                          | The page's top-level charts are h2; the "Concepts and foundations" part uses h3 under its h2. |

## Part 5 (P5F)

`tests/e2e/verification.spec.ts` adds browser checks that run in CI:

- **Reflow at 320 CSS pixels** (the width of a 1280-pixel window at 400% zoom): the dashboard,
  all 12 visualizers, the incident list and an incident, the Studio list and a scenario, a
  path, a comparison, a concept page and a lesson have no horizontal page scrolling. This
  found and fixed overflow on visualizer pages (grid tracks with a content minimum, unwrapped
  concept buttons, wide data tables), on lesson pages (the same grid problem) and in the
  dashboard's empty state. Wide data tables now scroll inside a focusable, labelled region,
  which WCAG 1.4.10 allows for data tables.
- **Keyboard and motion:** visualizer playback is operated with the keyboard alone, under
  emulated forced colours and reduced motion, and nothing advances without being asked.
- Forced colours: a screenshot of a visualizer in Edge with forced colours (dark palette)
  showed the primary button losing its outline and the selected option of segmented
  controls looking like the others, because forced colours drop backgrounds. Primary and
  danger buttons now carry a transparent border, which forced colours paint, and the selected
  segment gets a highlight border. This was inspected by the coordinating model from
  screenshots, not by a person using a high-contrast theme.

What was not checked: no screen reader was available (no NVDA, JAWS or VoiceOver pass), browser
zoom was represented by the viewport width rather than by zooming, forced colours were tried
with Edge's emulation of one dark palette only, and the Studio canvas remains pointer-first
(its outline panel and keyboard-driven connections graph are the alternatives). Axe passing is
not a manual verification.

## Part 5.1 (P5.1.4)

- **Page titles (WCAG 2.4.2, level A).** Every page had the same document title. The title now
  follows the page's main heading ("Circuit breakers · Senior Backend Academy"), including
  headings that appear after content loads (`src/app/pageTitle.ts`; unit test and a browser
  test over five pages).
- **Keyboard.** A browser test answers a question from its page to feedback with Tab, arrow
  keys, Space and Enter only, without the app's shortcuts.
- **Errors.** A page whose code cannot be downloaded is reported inside the shell, so the
  navigation stays reachable, with a reload button and the technical message collapsed.
- **Focus.** Choosing a progress file moves focus to the import choice. A disabled "Lock
  baseline design" button is described by the reason it is disabled (`aria-describedby`).
- **Automated checks** now also cover two new concept pages, the three new lessons at their
  diagram steps, a reworked path, a question with a table exhibit, mock interviews and the
  Code Lab list, in both themes: no violations.

Still not available in this environment: a screen reader, real browser zoom, Windows
high-contrast themes and touch devices. The usability inspection
(`docs/USABILITY_INSPECTION.md`) was an expert inspection by a model, not a study with
learners or with assistive technology users.

## Still to check by hand

- A full pass with a screen reader (NVDA or VoiceOver) through a lesson, a practice session and
  its report.
- Zoom to 400 percent by real browser zoom (320 px viewport checks cover the pages listed above).
- Windows high-contrast themes other than the one emulated dark palette.
- The System Design Lab canvas. Its outline panel edits the same graph by keyboard, but the
  canvas itself is pointer-first.
