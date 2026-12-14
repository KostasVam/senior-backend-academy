# How to use the Academy

A practical guide to the daily use of Senior Backend Academy. It uses the labels, routes and settings
as they exist now (navigation in `src/app/nav.ts`, routes in `src/app/router.tsx`). Page addresses
look like `https://kostasvam.github.io/senior-backend-academy/#/plan`; this guide writes only the part
after `#`.

Two things to keep in mind throughout:

- **The Academy is not a certification.** Answering questions correctly, finishing a lesson or
  completing a specialization shows rehearsed knowledge. It does not show that you work at a
  particular career level. Seniority is several dimensions, most of which a browser cannot observe
  (`docs/COMPETENCY_FRAMEWORK.md`).
- **The routines below are suggestions, not a proven optimum.** The application is built on
  retrieval practice, spaced review and similar ideas, and says where that evidence is thin
  (`docs/LEARNING_SCIENCE.md`). It cannot show that any routine works for you. Adjust them and watch
  what you actually retain.

## Orientation: where things are

**Two menus.** Since Part 8.2 there is a short **guided menu** and the original **full menu**. You can
switch between them at any time: "Explore everything" at the bottom of the guided menu, and "Guided menu"
in the full one. The choice is kept on this device only. A device that used the Academy before keeps the
full menu, with the guided menu offered once. Both menus reach the same pages at the same addresses.

| Guided menu | What it holds |
| --- | --- |
| Home (`/`) | Continue (your unfinished work first, otherwise the next activity in today's plan), today's plan, your goal and the time you have |
| Learn (`/learn`) | Lessons, Foundations, Concepts, Study modules, Knowledge paths, Specializations, Visualizers, Comparisons, "Find a topic" |
| Practise (`/practise`) | Due reviews and weak spots, Code Lab, System Design Studio, Incident Lab, Projects, Skill drills, Flashcards |
| Assess (`/assess`) | Test Out, Diagnostic, Mock interviews, Exam mode, Weakness trainer |
| My Progress (`/progress`) | Eight counts from your record, then Dashboard, Analytics, Roadmap, Modules, Bookmarks, Story Bank |
| AI Coach (`/coach`) | Export, connector setup and sharing |

During a lesson or a session, the bar above it shows where you are and offers **Exit** (nothing is
submitted), **Back to Today** (when Today started it) and, on a wide screen, **Focus**, which hides
the menu until you turn it off.

The full menu:

| Navigation group | Pages (route) |
| --- | --- |
| (top) | Dashboard (`/`), Today (`/plan`) |
| Academy | Foundations (`/foundations`), Concept Explorer (`/concepts`), Lessons (`/lessons`), Study Modules (`/modules`), Learning Roadmap (`/roadmap`), Specializations (`/specializations`), Flashcards (`/flashcards`) |
| Engineering Labs | Code Lab (`/code`), System Design Studio (`/lab`), Production Incident Lab (`/incidents`), Interactive Visualizers (`/visualizers`), Skill Drills (`/drills`), Engineering Projects (`/projects`) |
| Interview Prep | Diagnostic Assessment (`/diagnostic`), Mock Interviews (`/interviews`), Exam Mode (`/exam`), Weakness Trainer (`/trainer`), Story Bank (`/stories`) |
| Your data | Analytics (`/analytics`), Bookmarks (`/bookmarks`), Settings (`/settings`) |
| Secondary links | Accelerated track (`/track`), Content coverage (`/coverage`), How scores work (`/analytics/scoring`), Search with filters (`/search`) |

Also useful: `Ctrl K` or `/` opens search, and `g` followed by a letter jumps to a page (the list is
at the bottom of Settings).

The pages that do the planning are **Today**, the **Dashboard** and the **Learning Roadmap**. The
rest are places Today sends you to, or places you choose to visit.

## Answers to the common questions

### Where should a new learner start?

With the guided menu, a new profile is offered **Get started** (`/get-started`): four short steps
(goal, time, focus, how to start) that save a plan, all of them optional. Or follow these steps:

1. Open **Diagnostic Assessment**. Choose 40 or 60 questions if you have the time: the 20-question
   version cannot cover 21 modules and reports at domain level only. Say how sure you were on each
   answer; a correct guess is reported as a gap, not as knowledge.
2. Open **Today** (`/plan`) and press "Use these settings". Every field has a default (30 minutes,
   5 days a week, balanced, foundations "When a prerequisite needs it"). You can change any of it
   later under "Plan settings". Choose a **Goal** if you have one.
3. Follow Today. The Dashboard shows the next unfinished activity of today's plan with a Start
   button.

If you would rather browse than follow a plan, the **Learning Roadmap** orders subtopics as Fix,
Learn, Strengthen and Maintain from your answers (it falls back to a default order until you have
answered something).

New to the foundations themselves? Set the Goal to "Computer science foundations" or "Junior backend
fundamentals", or open **Foundations** and use "Suggested order".

### Where should an experienced Senior Engineer start?

Start with the Diagnostic Assessment at 40 or 60 questions, not with the lessons. Then use the
diagnostic report, the **Dashboard** ("Needs work" among tested modules) and the **Learning
Roadmap** to find where your answers are wrong or thin, and set a Goal in Today that matches the
role you are targeting. The sequence in section "Suggested sequence for an experienced Java/Python
backend engineer" below gives a concrete order. Use **Test Out** for material you believe you
already know, rather than re-reading it.

### How should foundational weaknesses be discovered?

- The **Diagnostic Assessment** samples all domains, foundations included.
- **Foundations** lists concepts by domain with their state, "Prerequisite gaps" (a wrong answer on
  a concept whose prerequisite has no correct answer yet) and "Due for review".
- Wrong answers on advanced material surface gaps automatically: with Today's Foundations setting
  at "When a prerequisite needs it", Today adds "Check the foundation: ..." when it finds one.
- **Test Out** on a whole domain card is the quickest broad check.

A concept you have not answered on shows "Not assessed". That means no evidence, not weakness.

### How should daily study be organized?

Use **Today** as the default, and set "Minutes on a study day" to what you can really spend (the
choices are 15, 30, 45, 60, 90 and 120). Today fills the time with a few activities: with 30
minutes at most two, with 45 or 60 at most three, with more at most four. Its order is fixed by
rule: activities you postponed, then "Repair a misconception", then "Due reviews", then the rest by
your Theory and practice setting. Activities that do not fit are listed as optional under "If you
have more time". See the workflows A to F below.

Each activity has Start, Mark done (for activities the app cannot detect, such as reading a
primer), Replace, Tomorrow and Skip. Nothing counts as "missed". "Pause plan" stops the plan
without penalty.

### When should the learner use Test Out?

When you think you already know a concept. Test Out is a short independent check (at most four
questions per concept: recall first, mechanism, application, and a misconception check). It is
offered:

- on a concept page (`/concepts/<id>`) as "Test out", when the concept has at least two mapped
  questions;
- on **Foundations**, per concept and per domain;
- on a specialization page as "Test out of the foundations";
- inside Today as "Test out: ..." or "Check the foundation: ..." activities.

Use it before a lesson on familiar material, and again later ("Check again") to see whether
something is still there. A Test Out result describes that test only, and a concept it could not
reach stays "Not assessed". It counts as independent evidence like any other answer.

### When should a concept or a lesson be studied?

- Study a **lesson** (`/lessons`) for a concept with no evidence, or after a confident mistake. A
  lesson goes from explanation and worked examples to answering on your own, keeps your place, and
  lets you skip steps; a skip is never counted as knowing it. Today schedules lessons as "New
  concept" or "Repair a misconception".
- Open a **concept** page (Concept Explorer) when you want to read rather than be taught: it offers
  views such as "Quick refresher", "Learn from foundations", "Understand the mechanism",
  "Production application" and "Interview preparation" (a view appears only when it has content).
- Do not read and then count it as learning. Opening pages is logged as activity, never as
  evidence. Answer something afterwards.

An answer given within 18 hours of studying a lesson counts as practice, not as independent
evidence. A delayed check needs at least a week since an earlier independent correct answer on
the same concept.

### When should visualizers be used?

**Interactive Visualizers** (12 simulations, for example Kafka consumer groups, transaction
isolation, locks and deadlocks, hash tables) suit mechanisms that are hard to picture: use one
after reading about the concept or when a mistake shows you misjudged how it behaves. Make the
prediction first, then step through, then answer the linked question. Using a visualizer is
practice. Only the linked questions count as evidence.

### When should a learner attempt a practical exercise?

- **Code Lab**: after a lesson or a wrong answer in SQL or Python topics. Exercises run in your
  browser tab and are limited to **SQL (PostgreSQL) and Python**. Java is not run in the browser;
  for Java, use **Engineering Projects** on your own machine.
  - In **exercises whose answer is a test suite** you write `test_*` functions, not the code. They pass only
    if they pass on a correct implementation and fail on every planted faulty one. Catching the
    planted faults does not prove a suite complete.
  - Some **SQL design exercises** are graded by behaviour (which inserts your schema accepts or
    refuses) or by the query plans your indexes produce, not by the exact statements you write.
- **Skill Drills**: when you want one skill at a time (code review, reading evidence, predicting
  output, estimation, comparing approaches, complexity, low-level design). This is a different
  slice of the same question bank, not a separate set of exercises.
- **Production Incident Lab** and **System Design Studio**: the longer written and reasoned
  exercises (below).

### How should projects be incorporated?

**Engineering Projects** are built in your own environment from a downloaded starter; the Academy
never sees your code. What you record there (stage status, acceptance reports, notes) is your own
report and is never counted as evidence of knowledge. Knowledge is still measured by the review
questions each stage links to. Practical consequences:

- Pick a project whose prerequisites you have shown (the Projects page has a prerequisites
  filter). Six projects exist: five in Java (LRU cache, equipment API with Spring Boot and
  PostgreSQL, distributed rate limiter with Redis, reliable event pipeline with Kafka, ferry
  reservation platform) and one in Python (satellite telemetry pipeline).
- Reserve time with the **Project block** in Today's "Plan settings": choose a project and a block
  of 15, 30, 45, 60 or 90 minutes. It comes after repair and due reviews, so on a heavy review day
  it may be listed as optional instead.
- Then answer the stage's review questions a few days later, so that the project and the evidence
  point at the same concept.

### When should a learner practise system design?

Use the **System Design Studio** once the underlying topics (data, messaging, consistency,
failure handling) have evidence, rather than as a first activity: it asks you to clarify
requirements, estimate capacity, draw the architecture, walk the critical workflows and test the
design against failures. "Guided" mode gives prompts and worked solutions; "interview" mode works
unaided. A reasonable cadence is one scenario a week, starting guided and moving to interview mode.
The reference architecture stays hidden until you reveal it. Rate your own design against it
honestly: design and incident work is self-assessed, and the app cannot check it.
Scenarios with the full Studio layer (12 of 19) add a requirements register, decisions with
rubrics and structured failure reasoning; start with one of them. The specializations place each
scenario after the lessons it relies on, for example the multi-region design after the
multi-region lesson.

### How should the Production Incident Lab be used?

Run an incident once its topic has some evidence. Each list entry shows what to prepare first
(the lessons that link it, or the concepts it assumes), its simulated investigation budget, and
whether it offers an optional leadership rehearsal. The budget is in simulated minutes, not a
real duration.

- **Running one.** Read the alert and the system context. Choose diagnostic steps: each costs
  simulated minutes and reveals evidence. Write your own diagnosis before the candidate causes
  appear. Then choose a mitigation, check whether service recovered, and choose a permanent fix.
  The 100-point score (`/analytics/scoring`) has four phases: investigation (the steps you
  took and the budget), root cause, mitigation and permanent fix. Your judgement of whether
  service recovered is not scored.
- **The notebook.** Keep your hypotheses there, with what supports or contradicts each and what
  you will check next. It is saved with the run and shown back in the debrief. It is not scored.
- **Debrief, leadership rehearsal and postmortem.** All three are optional and self-assessed:
  - The debrief compares your path with one efficient path and explains each choice.
  - The leadership rehearsal is offered on five incidents (retry storm, lease expiry, migration
    lock queue, semantic schema break, stale reads after failover). You plan roles, estimate
    impact, record decisions, draft updates for each audience and plan escalation, then compare
    with the reference and a descriptive rubric.
  - The blameless postmortem is saved with the run and is not scored.
- **What leadership work does not do.** It never changes the incident score, attempts or
  mastery. It is rehearsal on fictional scenarios, not evidence of professional incident
  leadership, which only real incidents with real people can show.

### How frequently should mock interviews be attempted?

There is no measured right number. A suggestion: while you are learning, one **Mock Interview** (30,
45 or 60 minutes) every one to two weeks; in the last week before an interview, one a day if you
can. Today adds "Interview rehearsal" automatically when an interview goal is within seven days or
when you tick it under "Preferred activities". You can use the interviewer option to have another
person mark. Mock answers are your own marks against a rubric, capped at 85 per cent per answer,
because the app cannot check them. Use **Story Bank** separately for behavioural rounds.

### How should mistakes be reviewed?

1. Read the explanation and the recorded misconception on the question itself.
2. Let the mistake feed the schedule: wrong answers return as **Due reviews** in Today, as
   **Flashcards** ("questions you last answered incorrectly") and in the **Weakness Trainer**, which
   puts confident mistakes first. A confident mistake is treated as the most important kind.
3. Study the concept if the mistake repeats: Today turns a repeated failure into "Repair a
   misconception".
4. Use **Bookmarks** to keep questions with a note; the page is titled "Bookmarks and notes".
5. On the Dashboard, check "Confidence calibration" for a pattern of
   overconfidence.

### What does mastery actually represent?

There are two related readings, and neither is a prediction of interview results (`/analytics/scoring`,
"How scores work").

- **Module and subtopic mastery** (Dashboard, Study Modules, Analytics): the quality of your recent
  independent answers (weighted toward the last three) multiplied by how much evidence you hold, with
  harder items weighing more, and with evidence fading over weeks. Repeating one easy question
  cannot push a subtopic beyond that question's small share. States: Untested, Thin evidence, Weak,
  Developing, Strong.
- **Concept state** (Foundations, Concept Explorer, Specializations): Not assessed, Learning, Needs
  practice, Demonstrated, Needs review, Retained. "Demonstrated" needs correct independent answers
  on at least two different items, at least one beyond recognising an option and at least one graded
  automatically. "Retained" additionally needs a correct answer at least a week after an earlier one,
  on a question not seen before.

What does not count: reading, visualizers, project work, skipping, hints and worked examples
(assisted), and answers given within 18 hours of seeing the answer. Self-assessed answers (mock
interviews, designs, incidents) count but are capped. A correct guess earns a quarter credit.
Mastery means "your answers have shown this, recently". It does not mean you can do the job at a
given level.

### How should learners interpret insufficient evidence?

As "unknown", never as "weak". The relevant labels:

- **Untested** (modules) and **Not assessed** (concepts): nothing answered yet.
- **Thin evidence**: you answered, but too little to rate (evidence below a quarter of what the
  subtopic needs).
- **Learning** with "Not enough evidence" (concepts): correct so far, but too few items or too
  narrow.
- A dimension of a concept can say "Not enough evidence" when only one distinct item is correct.

The fix is more varied, independent answers: a Test Out, topic practice from **Study Modules**, or
the practice step of a lesson. Repeating the same question does not help. Specialization pages also
state "No evidence yet", "Not yet correct" and "Study, not evidence" separately.

### How should learners export or synchronize their progress?

All progress is kept in your browser (IndexedDB). Clearing browser data, or switching browser or
device, starts from nothing unless you import an export.

- **Export and import (works everywhere).** In **Settings**, under "Your data", "Export progress"
  downloads a `.json` file (the page shows "Last export"). "Import progress..." opens a preview and
  offers **Merge** (keep what is here, add what is new) or **Replace** (discard this browser's
  progress first). Export before replacing, and export regularly: that file is your backup.
- **Cloud sync (configured on the deployed site, not yet fully verified).** The Settings page has
  a "Cloud sync" card. Sync works only if the site owner has set up their own backend
  (`docs/CLOUD_SYNC_SETUP.md`). The owner has done so for this deployment, but so far only the
  owner's first sign-in and upload have been verified; sync between devices has not. Until the
  owner's acceptance checks pass, keep exporting regularly, and move progress between devices by
  exporting on one and importing on the other.

### How can an AI assistant coach me? (AI Coach, `/coach`)

- **Manual export (works everywhere, no cloud).** The AI Coach page builds a summary of your
  progress in the browser: choose a preset, check the preview, then "Download JSON" or "Copy as
  text", and give it to the AI client you choose. Notes, answers, stories and project text are
  never included. The Academy sends nothing itself.
- **Connector (only where configured).** If the page shows "Connector endpoint: configured for
  this site", an AI client can read the summary you share ("Share with my AI connector", which
  needs cloud sync) and search the curriculum. It is read-only: it cannot record progress. The
  page gives the endpoint, the steps for Claude and the Project instructions
  (`docs/CLAUDE_COACH_SETUP.md`, `docs/COACHING_PROTOCOL.md`). It is not yet verified end to
  end with Claude, and other clients are not tested. If the page says "not configured for this
  site", use the manual export.
- **Copy for my Coach.** On the Home's AI Coach card, a concept page, the feedback after a wrong
  answer, a question page and My Progress, a button prepares one request ("what should I study
  next?", "explain this concept", "help me understand this mistake", "practise this as an
  interview question", "review my week"). You see a preview, copy it, and paste it into your
  assistant yourself. It carries the Academy link and id, never an answer you have not reached.

### Can my AI coach plan my next week or two? (Study plan, `/study-plan`)

Yes, as a proposal you check and adopt yourself (Part 8.3):

1. Open **Study plan** (from Today, the Home's goal card or the AI Coach page). Choose 7 or 14
   days and copy the request for your coach.
2. Paste it into your AI assistant. With the Academy connector it reads your summary and looks up
   real resources; without it, give it your coach summary from the AI Coach page. It answers with
   one JSON object (`docs/AI_STUDY_PLAN_GUIDE.md`).
3. Paste the answer into the Study plan page and choose **Check proposal**. The Academy checks
   every resource against its own content and explains what to watch for: missing prerequisites
   ("not yet shown", never "weak"), estimates far from its own, too little room for due reviews,
   an old summary. You see what Today would look like with and without the plan.
4. Adjust it (start date, minutes, study days, required or optional, order within
   prerequisites) and choose **Adopt this plan**, or Cancel. If it has errors, copy the repair
   report back to your coach.

Once adopted, Today takes a share of the plan on each study day, after your repair work, due
reviews and interview practice; a missed day is never piled onto the next. Do the work in the
Academy as usual: the plan adds no evidence and records nothing by itself. The plan page shows
where it stands, a review to copy to your coach, and Pause, Close, Remove or Import a new plan.
With cloud sync the plan follows you to your other devices (data version 6: update the Academy on
every device you sync).

---

## Workflows

Times are rough; Today also gives rough estimates. Every row assumes Today is set up. Rows marked
"optional" are skipped without penalty.

### A. Regular daily study

| Minutes | Suggested use |
| --- | --- |
| 30 | Open Today (or press Start on the Dashboard). Do "Due reviews" first, then one more activity (a lesson, "Independent practice" or a "Delayed check"). Two activities at most are planned. Leave "If you have more time" alone. |
| 45 | Same, with up to three activities. Add the weakest-subtopic "Topic practice" or a project block of 15 minutes. |
| 60 | Up to three activities. Typical shape: reviews, a lesson or "New concept", then one practical item (a Code Lab exercise, a visualizer plus its question, or a project block). |

Habits that apply to all three: answer before looking (turn on "Recall before revealing options" in
Settings under "Study plan"), state your confidence honestly, and end by looking at what Today shows
as done and what you skipped. If you miss days, do not catch up: nothing is overdue.

### B. Foundations refresh (experienced engineers revisiting university and Junior/Mid material)

| Step | What to do |
| --- | --- |
| 1 | In Today, choose Goal "Computer science foundations" (or "Junior backend fundamentals" / "Mid-level backend fundamentals"). These goals plan level 1 material as new material. |
| 2 | In Plan settings set "Foundations" to **Include** and "Target role" to your target, so that foundation concepts are offered through a Test Out first. |
| 3 | On **Foundations**, run "Test out" on one domain at a time (discrete mathematics, computer architecture, operating systems, data structures, algorithms, networking). Work the "Prerequisite gaps" list. |
| 4 | Study a lesson only where a Test Out showed a gap. Typical lessons: `hardware-*`, `os-*`, `dsa-*`, `math-*`. |
| 5 | Return to the same concepts a week later with "Check again" in "Due for review". |

Caveat: Today ranks "Foundations refresh" below repair and due reviews, and it is not among the
"Preferred activities" you can tick. The reasons are in `docs/BACKLOG.md`, section "From the Part 6.2 audit", finding F1. That
section holds the findings of an expert inspection of the learning workflow. If foundations is your
priority, use Foundations and a domain Test Out directly rather than waiting for Today.

### C. Senior interview preparation

Choose the matching Goal in Today. Add the interview date under "Interview date" (Plan settings or
Settings): review intervals are then capped so that everything comes back before the date.

| Time to interview | Goal to choose | What Today does, and what to add yourself |
| --- | --- | --- |
| Tomorrow | "Interview tomorrow" | No new material, no foundations. Repair of confident mistakes, due reviews, then a mock interview. Add: one pass through your **Story Bank** aloud. Sleep. |
| Three days | "Interview in three days" | Repair, review, rehearsal each day; new material only for essential concepts. Add: one Mock Interview a day, and a System Design Studio scenario in interview mode. |
| One week | "Interview in seven days" | Essential and expected concepts only, short delayed checks, regular rehearsal. Add: an **Exam Mode** sitting early in the week to find gaps, then Weakness Trainer. Two mocks. |
| Longer | "Custom interview preparation" with the interview date and "Priority technologies" | Behaves normally until the final week, then tightens. Before that, treat it as workflow A with the accelerated track and Study Modules for your priority technologies. |

Honest limits: scores here show rehearsed knowledge, and mock interviews are self-marked. If you can
arrange it, have another person interview you and use the interviewer option.

### D. Practical engineering (lessons plus a local project)

| Step | What to do |
| --- | --- |
| 1 | Pick a project on **Engineering Projects** whose prerequisites show as ready. Start with the smaller ones (LRU cache, level 1) before the event pipeline or the ferry reservation platform (level 3). |
| 2 | In Plan settings, turn on the Project block (15 to 90 minutes). |
| 3 | Before each stage, do the linked concept's lesson or a Test Out. After it, record your status, acceptance reports and notes on the project page. |
| 4 | A few days after the stage, answer its review questions. This is the only part that counts as evidence. |
| 5 | Use "Copy for AI review" on the project review if you want a second opinion; the Academy sends nothing anywhere itself. |

### E. Staff development

| Activity | How |
| --- | --- |
| Architectural judgement | **System Design Studio**: use interview mode, write the trade-offs you rejected, then reveal the reference. Add the Specializations pages "Software architecture" and "Staff engineering extension". |
| Technical ownership | **Production Incident Lab**: write a blameless postmortem and choose a permanent fix, not only a mitigation. |
| Communication | **Story Bank** (rehearse each story aloud within the 90 to 180 second target) and the review stages of the projects, where you write a decision you would record as an ADR. |
| Cadence | One design or incident a week, one project review per fortnight, one mock with a focus on design discussion every few weeks (the 45-minute interview includes one). |

The Staff engineering extension itself says it does not infer Staff-level competence from
completion: it shows you have practised the material. There is no graded long-form writing exercise
for Staff communication yet (`docs/BACKLOG.md`).

### F. Weekly review (about 20 to 30 minutes, once a week)

| Look at | Ask |
| --- | --- |
| My Progress: the eight counts (and "Copy for my Coach: review my week" if you use an assistant) | Did "shown on my own" grow, or only "lessons studied"? |
| Dashboard: "Recent mistakes", "Strongest and weakest" | Which mistakes repeat? Which tested module is weakest? |
| Dashboard: "Confidence calibration" | Am I confident where I am wrong? |
| Foundations: "Prerequisite gaps", "Due for review" | Is something underneath my weak areas? |
| Learning Roadmap: Fix and Learn counts | What should next week focus on? |
| Today: skipped and moved activities | Is the plan too big for my real time? Change "Minutes on a study day". |
| Bookmarks and notes | Did I write down what I want to retrieve again? |
| Application | Did I use any of this on the job or a project this week? Note it in a project record or a bookmark note. |
| Settings: "Last export" | Export progress. |

Then choose one thing to change: the Goal, the minutes, the theory and practice balance, or which
lab to visit.

---

## Suggested sequence for an experienced Java/Python backend engineer

For someone with several years of Java and Python who wants stronger foundations and preparation for
Senior and Staff roles. It uses existing pages only. Today works with **one Goal at a time**, so the
practical method is to switch the Goal as you move from step to step (Goal selector under "Plan
settings"; changing it never changes your history), and to open the matching specialization page
for the ordered stages. A specialization page's "Use as my learning goal" button sets the Goal.

| # | Step | Where to do it | How well the existing guidance supports it |
| --- | --- | --- | --- |
| 1 | Diagnostic assessment | Diagnostic Assessment, 40 or 60 questions | Fully supported. The Dashboard and Roadmap point to it before any history exists. |
| 2 | Data structures and algorithmic complexity | Specializations: "Computer science and backend foundations", stages "Data structures" and "Algorithms and complexity"; Goal "Computer science foundations"; Foundations domains; Accelerated track stage "Algorithm complexity analysis"; lessons `dsa-*` | Supported. Use "Include" for Foundations so Today offers Test Outs. |
| 3 | Computer architecture and operating systems | Same specialization, stages "Computer architecture" and "Operating systems"; visualizer "process memory"; lessons `hardware-*`, `os-*` | Supported, but the concept coverage is thinner than for later steps: `docs/FOUNDATIONS.md` lists unmodelled and deferred topics, and Foundations itself says how many topics have no concept yet. |
| 4 | Java collections and runtime behaviour | "Java backend engineering" stages "Java language fundamentals", "Collections and streams", "The JVM: memory and garbage collection"; Goal "Java backend engineering"; Accelerated track first stage | Supported. |
| 5 | Java concurrency and the memory model | "Java backend engineering" stage "Concurrency"; Accelerated track stage "Java concurrency and the memory model"; visualizers "Java thread interleaving" and locks and deadlocks; Project "LRU cache" concurrency stage | Supported. No Java runs in Code Lab, so practice is questions plus the project; the stage's scripted-interleaving exercise teaches race testing in Python. |
| 6 | Spring and Hibernate | "Java backend engineering" stages "Spring and the web layer", "SQL and Hibernate persistence", "Testing services"; Project "Equipment API with Spring Boot and PostgreSQL" | Partly supported. Transaction propagation and the persistence context have dedicated lessons; the rest of Spring and Hibernate is practised through questions and incidents (`docs/BACKLOG.md`). Expect to read primary documentation alongside. |
| 7 | SQL, transactions and database performance | "Database engineering" track; Goal "Database engineering"; Code Lab (SQL); lessons on relational model, normalization and indexes, transaction control; visualizer "transactions and isolation"; Incident "Postgres deadlocks" | Supported. |
| 8 | Kafka and distributed systems | "Distributed systems and messaging" track; Goal "Distributed systems"; Kafka visualizers; Project "Reliable event pipeline"; lesson "messaging and Kafka" | Supported. |
| 9 | Production engineering | "Production engineering" track; Goal "Production engineering"; Production Incident Lab (16 scenarios); Projects' failure and operate stages | Supported. |
| 10 | Architecture and technical leadership | "Software architecture" track; Goal "Software architecture" then "Lead and staff engineering"; System Design Studio; Story Bank | Supported for reading and reasoning. Written leadership practice is limited (see workflow E). |
| 11 | Engineering projects | Engineering Projects plus the Project block in Today | Supported, but Today does not choose the project for you or sequence projects with steps 4 to 9; you pick one per step. |
| 12 | Advanced Staff-level practice | "Staff engineering extension"; Goal "Lead and staff engineering"; interview-mode Studio scenarios; mock interviews | Supported as practice; it makes no claim about being Staff-level. |

Where the existing structure does **not** already deliver the sequence, and the suggested
adjustment to the guidance (not new tracks):

- **No single track encodes the 12 steps.** The Accelerated track (`/track`, "Accelerated track:
  senior Java/Python backend") covers the Java, database, Kafka and distributed topics of steps 2 and 4 to 9 in a different
  order, with collections, money, complexity and concurrency first. Treat it as the interview-oriented path and the specializations
  as the foundation-first path, and choose one as your main order.
- **The Goal and the Study track are separate controls.** The Goal (Today) decides what Today plans.
  The "Study track" in Settings and on the Accelerated track page only affects the Dashboard's
  suggestions, the Track page and Analytics. The "Senior backend engineering" goal names the
  accelerated track, but the planner does not follow its stage order. Do not expect choosing that
  goal to walk you through the track's stages.
- **Switching Goals by hand is the sequencing mechanism.** Re-examine the Goal at your weekly
  review: move on when the current specialization's core concepts show correct independent answers.
- **Python is not in this sequence by default.** Add "Python backend engineering" (and the
  satellite telemetry project) if your target role asks for it.

---

## What this guide did not verify

It describes the application's behaviour from its code and interface. It has not been tested with
learners, and the scheduling and thresholds quoted come from the code and `docs/ALGORITHMS.md`, not
from outcome studies.
