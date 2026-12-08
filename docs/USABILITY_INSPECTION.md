# Usability inspection: Senior Backend Academy

Date: 2026-12-08

## Method and limits

- **What this is.** An expert inspection by one evaluator, a language model, using Nielsen's ten heuristics and a cognitive walkthrough. At each step the questions were: will the learner know what to do, see the control, connect it to the goal, and understand the feedback?
- **What this is not.** It is not a study with learners. There are no task success rates, no timings from real users, and no claim that a real user would be confused. Every finding is an expert judgement about likely friction.
- **Build and browser.** A production build (`npm run build`, taken at about 03:50 local time on 2026-12-08, so it includes the heading-to-document-title sync) served with `vite preview`. One browser (Microsoft Edge via Playwright, Chromium engine).
- **Viewports.** Desktop 1280x800 and mobile 390x844. Most journeys were walked on desktop only. Mobile was inspected for the Dashboard, Today, a lesson and the design lab. Other mobile pages were not inspected.
- **States.** An empty profile, and a profile with history made by importing `tests/fixtures/exports/v4.json` through Settings ("Choose a progress file", then "Replace"). The fixture is small: 3 attempts, 1 session, no daily plan.
- **Not done.** No real users. No screen reader. No real devices or touch input. No keyboard-only audit beyond what Playwright used. No other browsers. No colour-contrast measurement. The WithContent retry callout ("This content could not be loaded") was not reproduced; see Loading and error states.
- **Evidence.** Screenshots were taken during the inspection and kept outside the repository (they are not published). They are cited by file name.
- **Severity scale (Nielsen).** 0 = not a problem, 1 = cosmetic, 2 = minor, 3 = major (important to fix), 4 = catastrophe. Nothing here reached 4. Frequency, impact and persistence are weighed in each justification.

## Journeys walked

### 1. First visit, empty storage

Steps: open `/`, read the page, follow "Start", read the Diagnostic page, open Today.

Worked:

- The first card ("Suggested next: Take a diagnostic assessment", with a reason) gives one clear start. `/diagnostic` explains what 20, 40 and 60 questions cover and says that guesses count as gaps (`empty-1280_.png`, `empty-1280_diagnostic.png`).
- The empty state states that progress is stored only in this browser.

Problems: U2 (duplicate calls to action), U3 (sidebar below the fold), U22 (lesson order has no starting point).

- The Today link on an empty profile opens an eight-field setup form (`empty-1280_plan.png`). It works, but a first-time learner is asked for goal, interview date, role, theory/practice balance and more before seeing any plan. The Dashboard does offer a lighter path ("Set up a daily plan").

### 2. Daily study with history

Steps: import the fixture, open the Dashboard, open Today (it shows the setup form because the fixture has no plan), press "Use these settings", return to the Dashboard, open Today, press Start on "Review 2 due items", answer, and look again.

Worked:

- After the plan exists, the Dashboard card reads "Today's plan, 0 of 2 done: Review 2 due items", with kind, minutes and reason (`j2b-dash-with-plan.png`).
- Today lists the planned tasks with minutes and reasons, and a separate "If you have more time. Optional" block (`j2b-today.png`). The "Plan for today, 30 minutes" total is honest ("About 8 of your 30 minutes").
- Start opened a Weakness trainer session with a clear "Why this is here" tag (`j2c-review-start.png`).

Problems: U1 (Dashboard button does not start the task), U4 (row actions), U21 (sparse-data panels).

- I did not complete the loop (answer, return, see "1 of 2 done"). The script's answer step failed on a free-text question, so the "see progress" step of this journey is **not verified**.

### 3. Answer a question in practice

Steps: `/modules`, a module page, "Start practice", answer, confidence, "Check answer", read the feedback, bookmark, add a note, "Next question", "End session", read the report.

Worked:

- Module page: the settings (subtopic, difficulty, count, feedback timing) sit beside the subtopic list, and the count of matching questions is shown (`j3-2-module.png`).
- Session: "Check answer" stays disabled and says why ("Answer and choose a confidence level to continue"). Confidence is asked before feedback. Keyboard hints are shown on the buttons (`j3-3-session.png`).
- Feedback: the correct and the chosen options are marked with text as well as colour. A tailored message appears ("Incorrect, and you were sure ... scheduled for an early review"). The explanation has myths, interview phrasing, references and review status (`j3-5-feedback-0.png`).
- Bookmark toggles to "Bookmarked", and the note field says "Saved on this device when you leave the field" (`j3-6-note.png`).

Problems: U5 (End session without confirmation), U6 (report button count), U7 (duplicated report lists), U8 (Next below the fold).

- I answered 3 of 10 questions (one by "I don't know").

### 4. Study a lesson to its checkpoints

Steps: `/lessons`, open "Hot partitions", read step 1, "Done, next step", reach step 2 (a checkpoint).

Worked:

- The two-pane layout shows the step list, "36 of 40 minutes for the recommended steps", and markers for checkpoints and the optional last step (`j4-lesson-1.png`, `j4-step2.png`).
- The checkpoint says plainly that only an unaided answer counts as evidence. The note under the buttons says reading and skipping are never evidence.

Problems: U9, U10 (mobile order), U22.

- I did not answer the checkpoints, so the completion of the four checkpoints and the end of the lesson are **not walked**.

### 5. Find a concept (Ctrl+K and search page), read it, Test Out

Steps: Ctrl+K on the Dashboard, type "retry backoff", Enter, read the concept page, press "Start Test Out", end the session, read the report; then `/search` with "idempotency".

Worked:

- The palette ranks "Retries with backoff and jitter" first, labels each result by kind and context, and the footer says "10 results" and links to "All results and filters" (`j5-palette-results.png`).
- The Test Out opens in recall-first mode: the options appear after you write something or say you don't know (`j5b-testout.png`).

Problems: U11 (three Test Out entry points and a dense page), U12 (search page), U6 (the Test Out report offers "Practise the 4 missed or guessed" when nothing was answered, `j5b-testout-report.png`).

- My script ended the Test Out early, so no answered Test Out report was seen.

### 6. Follow `/paths/dns-to-resilient-call`

Steps: open the path, read the header and the 20 steps down to the incident, follow the closing block.

Worked:

- The header says who it is for, which domains it crosses and what counts as evidence. Each step has a kind badge, a one-line reason and an evidence badge ("No evidence yet", "Reading, not evidence"). The incident is step 20, and the closing block ("Come back to it later") links to Today and the Weakness Trainer (`j6-path.png`).

Problems: U13 (no cue for where to start or continue).

### 7. Incident `incident-retry-storm-cascade`

Steps: open the incident intro.

Worked:

- The six-step "How it works" list, the 28-minute budget and a single primary "Start the investigation" are clear. The related concepts are linked (`j7-incident-1.png`).

Not walked: the investigation itself, the diagnosis, the mitigation and the review. This journey is only partly inspected.

### 8. Design lab `design-bank-transfer`

Steps: open the scenario, stage 1, stage 2 (typed a line), stage 10 (Architecture, with the editor and "Outline" disclosure), looked at the mobile layout.

Worked:

- The stage list, the "any order" note, Guided/Interview toggle and the explanation of what locking does are all visible (`j8-lab-1.png`). The editor offers JSON/PNG export and an outline alternative (`j8-lab-arch.png`).

Problems: U15 (stage 1 counted as written), U16 (disabled Lock with no reason).

- I did not lock the baseline, run the failure scenarios, or use "Reference and results". The reveal is **not walked**.

### 9. Code Lab SQL exercise

Steps: `/code`, open "Customers who never paid for an order", press Run.

Worked:

- The list page says in advance that the engine is about 15 MB for SQL and 14 MB for Python, and that it downloads on the first run (`j9-code-list.png`). On the exercise page, pressing Run showed "Loading the PostgreSQL engine. The first time this downloads about 15 MB." with the buttons disabled (`j9-ex-running.png`). The result then appeared as a table (`j9-ex-result.png`).
- Keyboard shortcuts for run and submit are written beside the editor.

Problems: U14 (the exercise's bookmark, note and report buttons are icon-only here but text-labelled on lessons, incidents and labs). The loading message is text only, with no progress indicator, which is acceptable on a local preview but was not tested on a slow connection.

- I did not write or submit a correct solution.

### 10. Review progress, export, import

Steps: Analytics (empty and with the fixture), Settings: import the fixture (Replace), Export, "Delete everything" (typed DELETE), import the exported file again (Merge).

Worked:

- The round trip works. The export file was named `senior-backend-academy-progress-2026-12-08.json`, the success message says to keep it safe, and after the delete and merge the page reports "3 attempts recorded" again. Deletion needs a typed DELETE. Merge and Replace are explained in one sentence each (`j10-after-export.png`).

Problems: U17 (import preview below the fold).

- I did not review the Analytics screenshots (`j10-analytics.png`, `j10-analytics-empty.png`) in detail, so I make no claims about that page.

## Findings

| Id  | Journey    | Location                                                     | Heuristic                                   | Sev | Problem as observed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Recommendation                                                                                                                                                             |
| --- | ---------- | ------------------------------------------------------------ | ------------------------------------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1  | 2          | `/` `DashboardPage.tsx`                                      | H2 match with the real world; H7 efficiency | 2   | With a plan, the Dashboard card names the next task ("Review 2 due items") but its primary button, drawn with a play icon, says "Open today's plan" and goes to `/plan`, where the task has to be started with a second Start (`j2b-dash-with-plan.png`, `j2b-today.png`). The icon promises an action the button does not perform. Frequency: every study day. Impact: one extra click and a doubt about which button starts the work.                                                                                                                                                                                                                                                                                                     | Make the button start the task, as the no-plan card's "Start" does, and keep a small "See the plan" link. Or drop the play icon and label it "Go to today's plan".         |
| U2  | 1          | `/` `DashboardPage.tsx`                                      | H8 minimalist design                        | 1   | On an empty profile the page shows "Suggested next: Take a diagnostic assessment [Start]" and, below it, an empty state with "Take a diagnostic" and "See the accelerated track". Two primary buttons lead to the same page (`empty-1280_.png`). Below that, 21 module rows all read "Untested".                                                                                                                                                                                                                                                                                                                                                                                                                                            | On first run, hide the second diagnostic button, or turn the suggestion card into the only call to action. Collapse the all-"Untested" module list until there is history. |
| U3  | all        | `Shell.tsx` sidebar                                          | H6 recognition; H7                          | 2   | At 1280x800 the sidebar's nav area is 647 px tall inside 1139 px of content. Ten of 24 links sit below the fold: Exam Mode, Weakness Trainer, Story Bank, Analytics, Bookmarks, Settings and the four "More" links. The screenshots show no scroll cue (`empty-1280_diagnostic.png`, which ends at "Diagnostic Assessment"). Settings holds export and import, so the data-safety path is hidden on common laptop heights.                                                                                                                                                                                                                                                                                                                  | Tighten spacing, collapse groups, or add a fade or scrollbar at the bottom of the nav. Pin Settings next to the theme toggle at the foot of the sidebar.                   |
| U4  | 2          | `/plan` `PlanPage.tsx`                                       | H2; H3 user control                         | 1   | Each required activity has four buttons: Start, Replace, Tomorrow, Skip (`j2b-today.png`). "Replace" does not say with what, and the three secondary actions have no description. I did not press them, so what Replace does is not observed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Add a short tooltip or helper line ("Replace: swap for another activity of the same kind"), or rename it "Swap".                                                           |
| U5  | 3          | `/session/:id` `SessionPage.tsx`                             | H5 error prevention                         | 2   | "End session" with 7 of 10 questions unanswered went straight to the report, with no confirmation or count of what remains (`j3-7-end.png`). The control is plain text next to the primary button. I did not check whether the session can be resumed afterwards.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Confirm when questions are unanswered ("7 questions are unanswered. End anyway?") and state whether the session can be resumed.                                            |
| U6  | 3, 5       | `/session/:id/report` `ReportPage.tsx`                       | H2; H1 system status                        | 2   | The report's main button reads "Practise the 10 missed or guessed" after 3 answers (0 correct) and 7 unanswered (`j3-7-end.png`). On a Test Out where nothing was answered it reads "Practise the 4 missed or guessed" (`j5b-testout-report.png`). The count seems to include unanswered questions, but the label says "missed or guessed".                                                                                                                                                                                                                                                                                                                                                                                                 | Count only missed or guessed answers, or relabel ("Practise the 10 you missed or skipped"). Hide the button when nothing was answered.                                     |
| U7  | 3          | `/session/:id/report` `SessionSummaryCard.tsx`               | H8                                          | 1   | "Still uncertain" and "Raised for follow-up" list the same three questions one after the other. In "What you studied" and "Raised for follow-up", a badge wraps away from its title so one item looks like two lines (`j3-7-end.png`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Merge the two lists or say how they differ. Keep badge and title on one line, or stack them consistently.                                                                  |
| U8  | 3          | `/session/:id` `SessionPage.tsx`                             | H7 efficiency                               | 1   | After checking an answer, the page is about 1570 px tall at 1280 wide. "Next question" is at the bottom, below the explanation, misconceptions, prerequisites and references (`j3-5-feedback-0.png`). Reading the explanation is the point, but a learner who has read it must scroll to continue.                                                                                                                                                                                                                                                                                                                                                                                                                                          | Repeat a "Next question" button at the top of the feedback block, or keep the action bar sticky.                                                                           |
| U9  | 4          | `/lessons/:id` `LessonPage.tsx`                              | H2; H4 consistency                          | 1   | On a checkpoint the buttons are "Answer", "Previous", "Skip this step" and "Next step" (`j4-step2.png`). "Skip" and "Next" both move on; the one-line note under them explains that skipping is not evidence, but not how Next differs from Skip. On reading steps the same slot says "Done, next step".                                                                                                                                                                                                                                                                                                                                                                                                                                    | Show "Next step" only after answering, or explain Skip vs Next in the note.                                                                                                |
| U10 | 4          | `/lessons/:id` at 390 px, `LessonPage.tsx`                   | H1; H6                                      | 2   | On mobile the step content comes first. The lesson title, the step list, the time estimate and "0 of 4 checkpoints answered" are below it, after the content (`mobile-lesson.png`). A learner arriving by link sees "What this lesson builds on" with no lesson name.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | On narrow screens show the title and a "Step 1 of 10" line above the content, and put the outline in a collapsed section.                                                  |
| U11 | 5          | `/concepts/:id` `ConceptPage.tsx`                            | H4 consistency; H8                          | 1   | The concept page offers three Test Out entry points with three labels: "Test out" (top), "Start Test Out" (in "What to do next") and "Test out of these 2" (in "Builds on"). The page then has several screens of status vocabulary ("Not assessed", "Not yet shown", "Evidence by kind", "Recognition, Mechanism, Recall") (`j5-concept.png`). The vocabulary is explained, but a first visit meets it all at once.                                                                                                                                                                                                                                                                                                                        | Use one label for the same action. Fold "Evidence by kind" into a collapsed section on first visit.                                                                        |
| U12 | 5          | `/search` `SearchPage.tsx`                                   | H6; H7                                      | 1   | "idempotency" returned 52 results in one unpaginated list of mixed kinds (concept, primer, design, question, flashcard, module). Each row shows only a kind badge and context, with no snippet showing why it matched (`j5-searchpage-results.png`). The palette is much better at showing the top results.                                                                                                                                                                                                                                                                                                                                                                                                                                 | Group by kind with counts, or cap at 20 with "Show more". Show the matched term.                                                                                           |
| U13 | 6          | `/paths/:id` `PathPages.tsx`                                 | H1; H7                                      | 2   | The path lists 20 steps with evidence badges. There is no "Start with step 1" or "Continue at step N", and lessons and simulations show "Reading, not evidence" forever, so the page cannot show where the learner stopped (`j6-path.png`). The page's own rule (only answers count) is reasonable, but the learner is left to pick a step.                                                                                                                                                                                                                                                                                                                                                                                                 | Add a "Start" or "Continue" button for the first step without evidence, and show "opened" on visited steps, labelled as not evidence.                                      |
| U14 | 4, 7, 8, 9 | detail pages: lesson, concept, path, incident, lab, exercise | H4 consistency; H3                          | 1   | Back and breadcrumb handling varies. Breadcrumbs exist only on the module and question pages. Lesson has a small "All lessons" link at the bottom, concept an "All concepts" button, path an "All paths" button, exercise a text line "Code Lab · SQL on PostgreSQL". Incident and lab pages have none and rely on the sidebar (`j7-incident-1.png`, `j8-lab-1.png`). Bookmark/note/report appear as text buttons on lab, incident and lesson, but as icons only on the exercise (`j9-ex-result.png`). I did not test whether the exercise text line is a link.                                                                                                                                                                             | Use one back pattern for all detail pages (a breadcrumb line above the h1). Use the same labelled buttons for item tools everywhere.                                       |
| U15 | 8          | `/lab/:id` `LabPage.tsx` (`stageTouched`)                    | H1 system status                            | 2   | On first opening, stage 1 "Understand the problem" has a green check and the footer says "1 of 18 stages written" (`j8-lab-1-full.png`), though nothing has been written. Stage 1 has no input at all (0 textareas), yet its heading says "Restate the problem in your own words". After typing in stage 2 it reads "2 of 18". The check is wrong, and the instruction asks for something the page cannot take.                                                                                                                                                                                                                                                                                                                             | Do not count the problem statement as written, or change its text to "Read the problem, then write your restatement in stage 2".                                           |
| U16 | 8          | `/lab/:id` `LabPage.tsx`                                     | H1; H9                                      | 1   | "Lock baseline design" is disabled in the footer, the stage list and the sidebar, on every stage seen. Nothing next to it says what is missing; the note below explains what locking does, not why it is unavailable. The new design canvas is an empty grey box with no hint ("Add a component") (`j8-lab-arch.png`).                                                                                                                                                                                                                                                                                                                                                                                                                      | Add a "Needs N more stages" or "Write at least ..." line next to the disabled button, and an empty-canvas hint.                                                            |
| U17 | 10         | `/settings` `SettingsPage.tsx`                               | H1; H7                                      | 2   | After choosing a file, the "Import this file?" panel, with the Merge and Replace buttons, opens below the Import button. At 1280x800 only its first line is visible and the choice itself is off screen (`j10-import-preview.png`). The page does not scroll to it. The Replace button discards local progress, so missing the panel is risky.                                                                                                                                                                                                                                                                                                                                                                                              | Scroll the panel into view and move focus to it when a file is chosen.                                                                                                     |
| U18 | all        | `RouteFallbacks.tsx` (`RouteError`), `router.tsx`            | H9 recover from errors                      | 2   | When a page chunk could not be fetched (simulated by aborting `assets/*.js` after first load, then opening `#/lessons`), the whole shell, including the sidebar, was replaced by "Something went wrong on this page" with the raw text "Failed to fetch dynamically imported module: http://localhost:4317/assets/LessonsPage-DSVnRy31.js" and one link, "Back to the dashboard" (`err-page-chunk.png`). There is no "Try again" or "Reload", no hint about offline or a new version, and no navigation. The `WithContent` callout has all of these; this path does not. A failed start-up also shows the raw URL ("The application could not start", with a reload hint). Frequency is low, but the message names a likely cause for none. | Reuse the `WithContent` wording and its Try again / Reload buttons for chunk-load errors. Hide the raw URL behind "Details". Keep the shell around the error.              |
| U19 | all        | `nav.ts`, page `h1`s                                         | H4 consistency                              | 1   | Sidebar labels, page titles and breadcrumbs differ in case and in wording (see the table below). The document title mirrors the h1 correctly on every page checked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Pick one wording for each page and use it in the nav, h1 and breadcrumb. Use sentence case throughout.                                                                     |
| U21 | 2          | `/` `DashboardPage.tsx`                                      | H1; H2                                      | 1   | With 3 attempts, "Strongest and weakest" lists Concurrency 0% as strongest and Kafka 0% as "Needs work" and then the same two again in the other column, all marked "Thin evidence" (`j2-d-dash-full.png`). The "Weekly score" card fills a large block to say "No scored attempts in the last eight weeks".                                                                                                                                                                                                                                                                                                                                                                                                                                | Hide "Strongest" when it equals the weak list or has no module above a threshold. Shrink empty chart cards.                                                                |
| U22 | 1, 4       | `/lessons` `LessonsPage.tsx`                                 | H6                                          | 1   | On an empty profile the list starts with level 2 and level 3 lessons ("Synchronization and thread pools", "Normalization ... query plan", which is marked "Draft content"), with no marker for where to begin and no sort or filter visible (`empty-1280_lessons.png`). Draft badges are good practice. The order rationale is not shown.                                                                                                                                                                                                                                                                                                                                                                                                   | Say how the list is ordered, or put a "Recommended first" marker on one lesson.                                                                                            |

(There is no U20: an earlier candidate, a stale document title on the session page, came from a build made before the title sync was added and does not reproduce in the current build.)

## Dashboard and Today

- **Relationship.** The Dashboard says "Where you stand, what is due, and what to do next." Today is "A short daily plan that fits the time you have." They share the sidebar group at the top with no sentence explaining the split. In practice the Dashboard is a status page with a single next-action card, and Today is the list.
- **One clear next action?** Yes, in all three states seen. Empty profile: "Suggested next: Take a diagnostic assessment". History but no plan: the same card, plus "Set up a daily plan". With a plan: "Today's plan, 0 of 2 done" naming the first task. There is only one next-action card in each state, which is a strength. Weaknesses are U1 (the button does not start the task) and U2 (a second diagnostic button on first run).
- **Above the fold, desktop 1280x800.** Header and description, the action card, then (with history) four stat tiles and the top of two charts (`j2b-dash-with-plan.png`). On an empty profile it is the card and the empty state, then the top of a 21-row table. The action card sits first and is outlined in the accent colour, so it wins attention. The stat row and the charts compete next, and for a learner with little history they hold little.
- **Mobile 390x844.** The title, description, action card and the first stat tile fit in the first screen. The stat tiles are stacked one per row, so the four tiles take about two screens before the charts (`j2-m-dash.png`). The action card keeps its position at the top.
- **Today with no plan.** The first visit shows a long setup form (8 controls) before any activity (`empty-1280_plan.png`, `j2-m-plan.png`). After saving, the plan page is short and clear, but its first Start and the "Replace/Tomorrow/Skip" trio are visually heavy (U4).
- **Not verified.** Whether the Dashboard card updates to "1 of 2 done" after the first task, because the journey loop was not completed.

## Navigation consistency

Sidebar labels versus the h1 (the document title equals the h1 plus " · Senior Backend Academy" on every route checked):

| Route                                     | Sidebar label              | Page h1 / document title                                                    | Breadcrumb or back link                                       | Mismatch                                                                                                              |
| ----------------------------------------- | -------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `/diagnostic`                             | Diagnostic Assessment      | Diagnostic assessment                                                       | none                                                          | case                                                                                                                  |
| `/modules`                                | Study Modules              | Study modules                                                               | none                                                          | case                                                                                                                  |
| `/modules/java-jvm`                       | Study Modules (active)     | Core Java and JVM                                                           | "Study modules / Module 1"                                    | breadcrumb says "Module 1", the h1 says the name; dashboard and session say "Java & JVM" (three names for one module) |
| `/concepts`                               | Concept Explorer           | Concept Explorer                                                            | none                                                          | none                                                                                                                  |
| `/concepts/:id`                           | Concept Explorer (active)  | concept name                                                                | "All concepts" button                                         | back label differs from the nav label                                                                                 |
| `/lessons/:id`                            | Lessons (active)           | lesson title                                                                | "All lessons" link at the bottom                              | position differs from the other detail pages                                                                          |
| `/interviews`                             | Mock Interviews            | Mock interviews                                                             | none                                                          | case                                                                                                                  |
| `/exam`                                   | Exam Mode                  | Exam mode                                                                   | none                                                          | case                                                                                                                  |
| `/trainer`                                | Weakness Trainer           | Weakness trainer                                                            | none                                                          | case                                                                                                                  |
| `/bookmarks`                              | Bookmarks                  | Bookmarks and notes                                                         | none                                                          | wording                                                                                                               |
| `/track`                                  | Accelerated track          | Accelerated track: senior Java/Python backend                               | none                                                          | longer h1 (fine), but the nav list mixes Title Case and sentence case                                                 |
| `/analytics/scoring`                      | How scores work            | How scores work                                                             | none                                                          | none; the page is "More" in the nav yet is linked as "How scores work" from sessions                                  |
| `/search`                                 | Search with filters (More) | Search                                                                      | none                                                          | wording; the nav also has a separate "Search" button that opens the palette                                           |
| `/paths`, `/compare`                      | not in the nav             | Knowledge paths, Comparisons                                                | "All paths" button on detail                                  | no active nav item on these pages (`titles.out` shows an empty active item); they are reachable only through links    |
| `/lab`                                    | System Design Studio       | System Design Studio                                                        | none                                                          | the route and the code call it "lab"; the h1 and nav agree                                                            |
| `/session/:id`                            | none                       | "Practice · Java & JVM", "Weakness trainer · 2 questions", "Test Out · ..." | label above the h1 ("Topic practice") or "Back to the lesson" | no sidebar item is active; no link to the module                                                                      |
| `/session/:id/report`                     | none                       | "Topic practice report"                                                     | "Dashboard" button                                            | no sidebar item active                                                                                                |
| `/question/:id`                           | none                       | question title                                                              | "Study modules / Distributed / distsys-resilience-010"        | breadcrumb shows the internal id                                                                                      |
| `/lab/:id`, `/incidents/:id`, `/code/:id` | parent active              | scenario title                                                              | none (exercise has a text line, not tested as a link)         | see U14                                                                                                               |

Deep pages lead back as follows. Question and module pages have breadcrumbs. Lesson, concept and path pages have a labelled link to their list. Lab and incident pages rely on the sidebar highlight. Session pages have no link back to the module they came from, only a "Back to the lesson" when the session came from a lesson. The sidebar is hidden behind a menu button on mobile, so those pages are one extra tap from a list (inferred from the layout; mobile was not exercised on lab and incident pages).

Title-case versus sentence-case: the sidebar uses Title Case for most entries ("Study Modules", "Mock Interviews") and sentence case for others ("Accelerated track", "Content coverage"). The h1s use both.

## Loading and error states

- **"Loading the content…"** (`WithContent.tsx`). Observed on `/question/distsys-resilience-010` when the content chunks were delayed by 4 s (`err-loading.png`). The message is a plain status paragraph. It is understandable and does not hide the sidebar. It has no spinner or progress, which is fine at this length.
- **Retry callout** ("This content could not be loaded", with Try again and Reload). **Not observed.** My attempts to make the content chunks fail either let the content load (it was already loaded) or broke start-up. So I cannot say how it looks. From the source, it distinguishes offline from a new version, says progress is unaffected, and has two buttons, which is good practice.
- **Page chunk failure.** Observed, and it is weaker than the callout: see U18.
- **Start-up failure.** "The application could not start" with a reload hint and the raw module URL.
- **Code Lab engine.** The size is stated before and during loading (see journey 9). A failed download was not simulated.

## What worked well (for balance)

- Every page checked has an h1 that matches the document title (the title sync was added during the inspection, after WCAG 2.4.2 Page Titled was found unmet: every page had had the same title).
- The confidence-first, feedback-after flow, with the disabled-button reason shown inline.
- Honest wording about evidence ("Not assessed ... says nothing either way about what you know"; "Reading, not evidence").
- Export and import round trip, with a typed confirmation for deletion.
- Up-front disclosure of the Code Lab download size.

## Response (Part 5.1, P5.1.4)

Every severity 2 finding was changed; two severity 1 findings were changed; the rest are in the
backlog (`docs/PART5_1_PLAN.md`). Changes were verified by automated tests, not by observing
learners.

| Finding | Change                                                                                                                                                                     | Test                                           |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| U1      | The plan card's primary button is "Start" and starts the next activity (through `/plan?start=`); "See today's plan" opens the plan.                                        | `tests/integration/dashboardStart.test.tsx`    |
| U3      | A fade at the bottom of the sidebar shows that the list continues below the fold.                                                                                          | Inspected in the build                         |
| U5      | "End session" with unanswered questions asks first ("End this session?").                                                                                                  | `tests/integration/flows.test.tsx`             |
| U6      | The report's practice button says what it holds: missed or guessed, unanswered, or both.                                                                                   | Type check; label logic in `ReportPage.tsx`    |
| U10     | On narrow screens the lesson title is shown above the step (hidden from screen readers, which meet the title first as the page heading).                                   | Inspected in the build                         |
| U13     | A path page says where to start or continue, with a button to that step.                                                                                                   | `tests/unit/explorer.test.ts`                  |
| U15     | Stages without input (such as "Understand the problem" in most scenarios) are not counted as written, and their guidance no longer asks for writing there.                 | `tests/unit/studio.test.ts`                    |
| U16     | A disabled "Lock baseline design" says what is missing.                                                                                                                    | Inspected in the build                         |
| U17     | Choosing a progress file scrolls the import choice into view and moves focus to it.                                                                                        | `tests/e2e/smoke.spec.ts` (import still works) |
| U18     | A page whose code cannot be loaded is reported inside the shell, with offline or new-version wording, "Reload the page", and the module address under "Technical details". | `tests/integration/routeError.test.tsx`        |
| U21     | A module is never listed as both strongest and needing work, and nothing at 0% is listed as strongest.                                                                     | Type check; selection in `DashboardPage.tsx`   |

Not changed: U2, U4, U7, U8, U9, U11, U12, U14, U19, U22 (cosmetic, severity 1).
