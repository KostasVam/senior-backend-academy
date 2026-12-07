# Accessibility

The target is WCAG 2.2 level AA. This file says what is checked automatically, what was
built for it, and what still needs a person to check.

## Checked automatically

`tests/e2e/accessibility.spec.ts` runs axe-core (WCAG 2.0, 2.1 and 2.2, levels A and AA) on the
production build:

- pages: dashboard, Today, Foundations, the concept list and a concept page, the lesson list, two
  lesson steps (an explanation and a diagram), a session report with its summary, Analytics,
  Bookmarks, a question page and Settings;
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

## Still to check by hand

- A full pass with a screen reader (NVDA or VoiceOver) through a lesson, a practice session and
  its report.
- Zoom to 400 percent and a 320 px wide viewport on every page.
- Windows high-contrast mode (forced colours): there are no rules for it yet.
- The System Design Lab canvas. Its outline panel edits the same graph by keyboard, but the
  canvas itself is pointer-first.
