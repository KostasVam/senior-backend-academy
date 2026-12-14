/** Concept registry: software-engineering. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'git-version-control',
    title: 'Version control with Git: commits, branches, merging and undoing',
    aliases: ['git', 'git branching', 'merge vs rebase', 'git revert', 'git reset', 'reflog'],
    domain: 'software-engineering',
    summary:
      'Git stores history as a graph of commit snapshots, each pointing to its parents; a branch is a movable name for one commit. Merge and rebase integrate branches differently, and undoing a change means adding a commit (revert) or moving pointers (reset), which is only safe for commits nobody else has.',
    modules: [{ module: 'architecture-ddd', subtopic: 'styles-evolution' }],
    objectives: [
      {
        id: 'git-model',
        level: 1,
        text: 'Describe a commit as a snapshot with parent pointers and a branch as a movable name for one commit, and say what HEAD refers to.',
        relevance: 'essential',
      },
      {
        id: 'git-merge-rebase',
        level: 2,
        text: 'Choose between merge and rebase for a given branch, and explain why rewriting commits that others have based work on harms them.',
        relevance: 'essential',
      },
      {
        id: 'git-undo',
        level: 2,
        text: 'Choose revert, reset or amend to undo a change depending on whether it is published.',
        relevance: 'expected',
      },
    ],
    related: ['refactoring-and-technical-debt', 'code-review'],
    assessments: [
      { kind: 'question', id: 'arch-styles-011', objective: 'git-model', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'arch-styles-012',
        objective: 'git-merge-rebase',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'arch-styles-013',
        objective: 'git-undo',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'Pro Git, Branches in a Nutshell',
        url: 'https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell',
        kind: 'official',
      },
      { title: 'Git documentation: git-rebase', url: 'https://git-scm.com/docs/git-rebase', kind: 'official' },
      { title: 'Git documentation: git-revert', url: 'https://git-scm.com/docs/git-revert', kind: 'official' },
    ],
    versions: [
      {
        tech: 'Git',
        range: '2.23+',
        note: '`git switch` and `git restore` were added in 2.23; `git checkout` still works for both jobs.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations:
        'Checked against Pro Git (branches), git-rebase and git-revert pages; lesson commands (merge, revert -m 1, reset, reflog) re-run on Git 2.50. Not covered: conflict resolution, cherry-pick, interactive rebase. Staging, remote-tracking branches and the reflog are taught in the lesson but not assessed.',
      fingerprint: '1869efb62db789f2',
    },
  },
  {
    id: 'modularity-coupling-cohesion',
    title: 'Modularity, coupling and cohesion',
    aliases: [
      'coupling',
      'cohesion',
      'separation of concerns',
      'module boundaries',
      'information hiding',
      'low coupling high cohesion',
    ],
    domain: 'software-engineering',
    summary:
      'A module is a unit with a name and a well-defined interface. Cohesion is the strength of association of the elements within a module; coupling is the interdependence among modules. Separation of concerns divides a system by area of interest, and the aim is high cohesion, loose coupling and a change that touches one place.',
    modules: [
      { module: 'architecture-ddd', subtopic: 'design-principles' },
      { module: 'architecture-ddd', subtopic: 'boundaries' },
    ],
    objectives: [
      {
        id: 'mcc-define',
        level: 1,
        text: "Define coupling, cohesion and separation of concerns, and tell a cohesive module from a catch-all one and loose coupling from knowledge of another module's internals.",
        relevance: 'essential',
      },
      {
        id: 'mcc-costs',
        level: 2,
        text: 'Judge whether to share or duplicate code by whether it changes for the same reason, and recognise coupling that arrives through shared data or chains of synchronous calls.',
        relevance: 'essential',
      },
      {
        id: 'mcc-boundaries',
        level: 2,
        text: 'Place a module boundary and a dependency direction (layered or hexagonal), and distinguish a module boundary from a deployment boundary.',
        relevance: 'expected',
      },
    ],
    related: ['solid-principles', 'architecture-basics'],
    resources: [
      { kind: 'primer', id: 'architecture-ddd/design-principles' },
      { kind: 'primer', id: 'architecture-ddd/styles-evolution' },
      { kind: 'primer', id: 'architecture-ddd/boundaries' },
      { kind: 'flashcard', id: 'concept-arch-distributed-monolith' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'arch-principles-007',
        objective: 'mcc-define',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'arch-principles-004',
        objective: 'mcc-costs',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'arch-boundaries-011',
        objective: 'mcc-boundaries',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'arch-styles-001',
        objective: 'mcc-boundaries',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'arch-boundaries-006',
        objective: 'mcc-boundaries',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'SWEBOK Guide V4.0a, Software Design KA, Software Design Principles',
        url: 'https://ieeecs-media.computer.org/media/education/swebok/swebok-v4.pdf',
        kind: 'spec',
        locator: 'Chapter 3, Software Design Principles: modularization, encapsulation, coupling, cohesion',
      },
      {
        title: 'Clean Architecture (Martin)',
        kind: 'book',
        locator: 'Chapter 13, Component cohesion; Chapter 14, Component coupling',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Definitions of coupling, cohesion, modularization, encapsulation and separation of concerns checked against SWEBOK V4.0a (fetched). Not verified: the Clean Architecture chapters (not opened); the share-or-duplicate and shared-data coupling judgements are practice, not in SWEBOK; information hiding is only in one explanation.',
      fingerprint: 'f31675e17d69cd68',
    },
  },
  {
    id: 'solid-principles',
    title: 'SOLID design principles',
    aliases: [
      'SOLID',
      'single responsibility',
      'open closed',
      'Liskov substitution',
      'interface segregation',
      'dependency inversion',
      'composition over inheritance',
    ],
    domain: 'software-engineering',
    summary:
      'SOLID is five object-oriented design heuristics, single responsibility, open/closed, Liskov substitution, interface segregation and dependency inversion, that lower coupling and keep change cheap. They are judged by the cost of the next change, not applied as rules.',
    modules: [{ module: 'architecture-ddd', subtopic: 'design-principles' }],
    objectives: [
      {
        id: 'solid-recognise',
        level: 1,
        text: 'State each SOLID principle and recognise which one a piece of code or a review finding violates.',
        relevance: 'essential',
      },
      {
        id: 'solid-lsp-contract',
        level: 2,
        text: "Explain Liskov substitution as honouring the base type's contract, and find the lines of a subtype that expect more or promise less than its base.",
        relevance: 'expected',
      },
      {
        id: 'solid-composition',
        level: 2,
        text: "Explain why inheritance couples a subclass to its superclass's implementation, and extend behaviour with composition and delegation instead.",
        relevance: 'expected',
      },
    ],
    prerequisites: ['modularity-coupling-cohesion'],
    related: ['design-patterns-intent'],
    resources: [{ kind: 'primer', id: 'architecture-ddd/design-principles' }],
    assessments: [
      {
        kind: 'question',
        id: 'arch-principles-003',
        objective: 'solid-recognise',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'arch-principles-002',
        objective: 'solid-lsp-contract',
        dimensions: ['mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'arch-principles-001',
        objective: 'solid-composition',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'arch-principles-005',
        objective: 'solid-composition',
        dimensions: ['application', 'recognition'],
      },
    ],
    readings: [
      {
        title: 'Robert C. Martin: The Single Responsibility Principle (2014)',
        url: 'https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html',
        kind: 'article',
      },
      {
        title: 'Robert C. Martin: The Open Closed Principle (2014)',
        url: 'https://blog.cleancoder.com/uncle-bob/2014/05/12/TheOpenClosedPrinciple.html',
        kind: 'article',
      },
      {
        title: 'Robert C. Martin: Design Principles and Design Patterns (2000)',
        url: 'https://web.archive.org/web/20150906155800/http://www.objectmentor.com/resources/articles/Principles_and_Patterns.pdf',
        kind: 'article',
        locator: 'Principles of Object Oriented Class Design: OCP, LSP, DIP, ISP',
      },
      {
        title: 'Liskov and Wing: A Behavioral Notion of Subtyping, ACM TOPLAS 16(6), 1994',
        url: 'https://www.cs.cmu.edu/~wing/publications/LiskovWing94.pdf',
        kind: 'paper',
        locator: 'Subtype Requirement; pre-condition and post-condition rules',
      },
      {
        title: 'Clean Architecture (Martin)',
        kind: 'book',
        locator: 'Chapter 11, DIP: The Dependency Inversion Principle',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: SRP and OCP (Martin 2014 posts), OCP, LSP, DIP, ISP (Martin 2000 paper via archive), LSP contract rules (Liskov and Wing 1994). Not verified: the inheritance-versus-composition objective (no source read), the exact DIP wording of the primer (2000 paper words it as depend upon abstractions), Clean Architecture locator.',
      fingerprint: '30ded2c87844cf57',
    },
  },
  {
    id: 'design-patterns-intent',
    title: 'Design patterns: intent, look-alikes and judgement',
    aliases: [
      'design patterns',
      'GoF patterns',
      'adapter vs decorator vs proxy',
      'strategy vs state',
      'overengineering',
    ],
    domain: 'software-engineering',
    summary:
      'A design pattern is a named solution to a recurring design problem in a context. Patterns are told apart by intent, not by class shape, and each costs indirection, so the skill is recognising the pattern in use and adding one only when a real force calls for it.',
    modules: [
      { module: 'design-patterns', subtopic: 'creational-structural' },
      { module: 'design-patterns', subtopic: 'behavioral' },
      { module: 'design-patterns', subtopic: 'applied-judgement' },
    ],
    objectives: [
      {
        id: 'dp-identify',
        level: 1,
        text: 'Identify the pattern that fits a described problem and tell look-alikes apart by intent: Adapter, Decorator, Proxy and Facade; Strategy, State and Command.',
        relevance: 'essential',
      },
      {
        id: 'dp-behaviour',
        level: 2,
        text: 'Replace a repeated conditional with Strategy or a chain of handlers, say who selects the behaviour, and find the line that breaks a chain.',
        relevance: 'expected',
      },
      {
        id: 'dp-judgement',
        level: 3,
        text: 'Judge whether a pattern or abstraction earns its cost, name the force that motivates it, and propose the smaller change when it does not.',
        relevance: 'expected',
      },
    ],
    related: ['solid-principles', 'modularity-coupling-cohesion'],
    resources: [
      { kind: 'primer', id: 'design-patterns/creational-structural' },
      { kind: 'primer', id: 'design-patterns/behavioral' },
      { kind: 'primer', id: 'design-patterns/applied-judgement' },
      { kind: 'flashcard', id: 'concept-patterns-wrapper-intent' },
      { kind: 'flashcard', id: 'concept-patterns-state-vs-strategy' },
    ],
    assessments: [
      { kind: 'question', id: 'patterns-creational-004', objective: 'dp-identify', dimensions: ['recognition'] },
      {
        kind: 'question',
        id: 'patterns-creational-007',
        objective: 'dp-identify',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'patterns-behavioral-004',
        objective: 'dp-identify',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'patterns-creational-001',
        objective: 'dp-identify',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'patterns-applied-006',
        objective: 'dp-identify',
        dimensions: ['recognition', 'application'],
      },
      { kind: 'question', id: 'patterns-behavioral-001', objective: 'dp-behaviour', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'patterns-behavioral-005',
        objective: 'dp-behaviour',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'patterns-applied-007',
        objective: 'dp-judgement',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'arch-principles-006',
        objective: 'dp-judgement',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [{ title: 'Martin Fowler: Yagni', url: 'https://martinfowler.com/bliki/Yagni.html', kind: 'article' }],
    review: {
      status: 'draft',
      on: '2026-12-07',
      by: 'second-model',
      limitations:
        'Kept draft after second-model review: two of its three primers (creational-structural, behavioral) stay draft because the Gang of Four book could not be fetched. Mappings read and sound; the applied-judgement primer is reviewed.',
    },
  },
  {
    id: 'refactoring-and-technical-debt',
    title: 'Refactoring and technical debt',
    aliases: ['refactoring', 'code smells', 'characterization tests', 'technical debt', 'tech debt payback'],
    domain: 'software-engineering',
    summary:
      'Refactoring changes the internal structure of code without changing its observable behaviour, in small steps protected by tests. Technical debt is a trade of speed now for cost later, with interest paid in slower changes; it is repaid where it slows delivery or raises risk.',
    modules: [
      { module: 'architecture-ddd', subtopic: 'design-principles' },
      { module: 'design-patterns', subtopic: 'applied-judgement' },
      { module: 'leadership', subtopic: 'delivery-incidents' },
    ],
    objectives: [
      {
        id: 'refactor-define',
        level: 1,
        text: 'Define refactoring as behaviour-preserving restructuring in small checked steps, and tell it apart from a bug fix, a performance change or a rewrite.',
        relevance: 'essential',
      },
      {
        id: 'refactor-safely',
        level: 2,
        text: 'Order the steps of a refactoring of untested legacy code: pin behaviour with tests, create a seam, move in small steps, and keep each state releasable.',
        relevance: 'essential',
      },
      {
        id: 'debt-tradeoff',
        level: 2,
        text: 'Explain technical debt as a trade with ongoing interest, estimate the payback of paying it down, and weigh it against feature work.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['regression-tests'],
    related: ['code-review', 'solid-principles'],
    resources: [
      { kind: 'primer', id: 'leadership/delivery-incidents' },
      { kind: 'primer', id: 'architecture-ddd/styles-evolution' },
      { kind: 'flashcard', id: 'concept-arch-technical-debt-quadrant' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'arch-principles-008',
        objective: 'refactor-define',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'patterns-applied-005',
        objective: 'refactor-safely',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'leadership-delivery-005',
        objective: 'refactor-safely',
        dimensions: ['application', 'communication'],
      },
      { kind: 'question', id: 'leadership-ownership-004', objective: 'debt-tradeoff', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'leadership-delivery-003',
        objective: 'debt-tradeoff',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Martin Fowler: Definition of Refactoring',
        url: 'https://martinfowler.com/bliki/DefinitionOfRefactoring.html',
        kind: 'article',
      },
      {
        title: 'Refactoring (Fowler), 2nd edition',
        kind: 'book',
        locator: 'Chapter 2, Principles in Refactoring: Defining Refactoring',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Definition checked on the Fowler page (behaviour preservation only). Small steps, characterization tests and seams follow the book and Feathers, not opened. Technical-debt payback and trade-off rest on the reviewed leadership primer and are judgement. Open behavioural item leadership-delivery-005 is a borderline mapping.',
      fingerprint: '6d11df098cb2f72a',
    },
  },
  {
    id: 'code-review',
    title: 'Code review',
    aliases: ['pull request review', 'peer review', 'review feedback', 'change size'],
    domain: 'software-engineering',
    summary:
      'Code review is a colleague examining a change before it merges, to improve correctness, design and shared understanding. It works when changes are small and single-purpose, and when feedback is specific, explained, and separates what blocks a merge from preference.',
    modules: [
      { module: 'leadership', subtopic: 'collaboration-influence' },
      { module: 'testing', subtopic: 'strategy-design' },
    ],
    objectives: [
      {
        id: 'review-purpose',
        level: 1,
        text: 'Explain what a review adds beyond passing tests, and why small, single-purpose changes get better reviews.',
        relevance: 'essential',
      },
      {
        id: 'review-feedback',
        level: 2,
        text: 'Write review comments that are specific, explain the reason, and separate blocking issues from suggestions.',
        relevance: 'expected',
      },
      {
        id: 'review-design',
        level: 3,
        text: 'Review a design for abstractions that do not earn their cost, and explain the decision rule rather than a taste.',
        relevance: 'expected',
      },
    ],
    related: ['refactoring-and-technical-debt', 'design-patterns-intent'],
    resources: [
      { kind: 'primer', id: 'leadership/collaboration-influence' },
      { kind: 'primer', id: 'testing/strategy-design' },
      { kind: 'flashcard', id: 'concept-leadership-review-comments' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'arch-principles-009',
        objective: 'review-purpose',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'leadership-collab-002',
        objective: 'review-feedback',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'arch-principles-006',
        objective: 'review-design',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Software Engineering at Google (Winters, Manshreck, Wright)',
        kind: 'book',
        locator: 'Chapter 9, Code Review',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Small changes, fast turnaround and knowledge sharing checked against Software Engineering at Google chapter 9 (web edition). Comment style (specific, reasoned, blocking versus optional) is guidance from the reviewed leadership primer, not verified. leadership-collab-002 is a behavioural item and a borderline mapping for review-feedback.',
      fingerprint: 'caf7a4fc38c1eb2b',
    },
  },
  {
    id: 'requirements-and-nfrs',
    title: 'Requirements: functional, non-functional and clarifying a vague request',
    aliases: [
      'requirements',
      'non-functional requirements',
      'quality attributes',
      'SLO as requirement',
      'clarifying questions',
    ],
    domain: 'software-engineering',
    summary:
      'Requirements say what a system must do (functional) and how well (non-functional: latency, availability, consistency, scale). A vague wish becomes a requirement when it is measurable and can be checked in production, and an unclear request becomes one by asking the questions that change the design.',
    modules: [
      { module: 'system-design', subtopic: 'requirements-estimation' },
      { module: 'leadership', subtopic: 'collaboration-influence' },
    ],
    objectives: [
      {
        id: 'req-nfr',
        level: 2,
        text: 'Restate a vague quality wish as a measurable non-functional requirement with a number, a window and a way to verify it, and separate it from a design decision.',
        relevance: 'essential',
      },
      {
        id: 'req-clarify',
        level: 3,
        text: 'Turn an ambiguous request into scoped requirements: ask the questions whose answers change the design, record assumptions and agree success criteria.',
        relevance: 'expected',
      },
    ],
    related: ['architecture-basics'],
    resources: [
      { kind: 'primer', id: 'system-design/requirements-estimation' },
      { kind: 'flashcard', id: 'concept-sysdesign-non-functional-requirements' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-estimation-004',
        objective: 'req-nfr',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-008',
        objective: 'req-clarify',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'leadership-collab-005',
        objective: 'req-clarify',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Google SRE book: Service Level Objectives',
        url: 'https://sre.google/sre-book/service-level-objectives/',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'SLO form (indicator, target, window) checked against the Google SRE book chapter. Not covered: writing functional requirements, acceptance criteria, traceability. The clarification objective rests on two open interview items and the reviewed primer and is judgement, not checked against a requirements-engineering source.',
      fingerprint: '7421bb19491e0913',
    },
  },
  {
    id: 'architecture-basics',
    title: 'Software architecture: styles, decisions and trade-offs',
    aliases: [
      'software architecture',
      'architectural styles',
      'ADR',
      'architecture decision record',
      'monolith vs microservices',
    ],
    domain: 'software-engineering',
    summary:
      'An architectural style is a set of constraints that trades some freedom for a property such as testability, independent deployment or auditability. Architecture is the significant decisions and their trade-offs; they are recorded in ADRs and chosen by the forces the system actually has.',
    modules: [
      { module: 'architecture-ddd', subtopic: 'styles-evolution' },
      { module: 'architecture-ddd', subtopic: 'boundaries' },
    ],
    objectives: [
      {
        id: 'arch-style-structure',
        level: 2,
        text: 'Explain how layered and hexagonal styles differ in the direction of source dependencies, and what each trades.',
        relevance: 'essential',
      },
      {
        id: 'arch-decisions',
        level: 2,
        text: 'Write an architecture decision record: context, decision, alternatives, consequences, and supersede instead of editing when a decision changes.',
        relevance: 'expected',
      },
      {
        id: 'arch-style-selection',
        level: 3,
        text: 'Compare layered, modular monolith, hexagonal, event-driven, microservice, service-oriented and event-sourced styles by what each buys and costs, and say when not to use each.',
        relevance: 'expected',
      },
      {
        id: 'arch-tradeoffs',
        level: 4,
        text: 'Recommend an architecture for a team and set of forces, compare realistic options including a modular monolith and an incremental migration, and state what evidence would change the recommendation.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['modularity-coupling-cohesion'],
    related: ['requirements-and-nfrs'],
    resources: [
      { kind: 'primer', id: 'architecture-ddd/styles-evolution' },
      { kind: 'primer', id: 'architecture-ddd/boundaries' },
      { kind: 'flashcard', id: 'concept-arch-adr' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'arch-styles-014',
        objective: 'arch-style-selection',
        dimensions: [
          'recognition',
          'application',
        ],
      },
      {
        kind: 'question',
        id: 'arch-styles-015',
        objective: 'arch-tradeoffs',
        dimensions: [
          'application',
          'communication',
        ],
      },
      {
        kind: 'question',
        id: 'arch-styles-016',
        objective: 'arch-style-selection',
        dimensions: [
          'transfer',
          'communication',
        ],
      },
      {
        kind: 'design',
        id: 'design-monolith-migration',
        objective: 'arch-tradeoffs',
        dimensions: ['application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'arch-styles-001',
        objective: 'arch-style-structure',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'arch-styles-006',
        objective: 'arch-decisions',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'arch-styles-003',
        objective: 'arch-tradeoffs',
        dimensions: ['application', 'communication', 'transfer'],
      },
      {
        kind: 'question',
        id: 'arch-styles-009',
        objective: 'arch-tradeoffs',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Michael Nygard: Documenting Architecture Decisions',
        url: 'https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'bf645a2944dc91e4',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added objective arch-style-selection and assessments arch-styles-014 to 016, and moved design-monolith-migration to an assessment; checked by an independent model against Cockburn and Fowler sources. No human review.",
    },
  },
  {
    id: 'incremental-modernization',
    title: 'Incremental modernization (strangler fig, seams, parallel run)',
    aliases: ['strangler fig', 'branch by abstraction', 'anti-corruption layer', 'characterization test', 'parallel run', 'shadow traffic', 'legacy migration', 'change data capture'],
    domain: 'software-engineering',
    summary:
      'Replacing a legacy system piece by piece while it keeps serving users: pin current behaviour with characterization tests, introduce seams, route slices to the new implementation, protect the new model with an anti-corruption layer, and move data ownership in stages that can each be verified and reversed.',
    modules: [
      { module: 'architecture-ddd', subtopic: 'styles-evolution' },
      { module: 'architecture-ddd', subtopic: 'boundaries' },
    ],
    objectives: [
      {
        id: 'im-seams',
        level: 2,
        text: 'Explain why incremental replacement is usually safer than a rewrite, and introduce a seam in legacy code (branch by abstraction, a facade) after pinning its behaviour with characterization tests.',
        relevance: 'essential',
      },
      {
        id: 'im-strangler',
        level: 3,
        text: 'Plan a strangler-fig extraction: routing at a facade, an anti-corruption layer between the legacy and the new model, and an order of slices by value and risk.',
        relevance: 'essential',
      },
      {
        id: 'im-data',
        level: 3,
        text: 'Move data ownership between systems safely: compare change data capture with dual writes, verify with a parallel run and reconciliation, and plan cut-over and rollback per stage.',
        relevance: 'expected',
      },
      {
        id: 'im-exit',
        level: 4,
        text: 'Argue for or against a full rewrite in a concrete case: the risks of each path, the conditions under which a rewrite is justified, and the measures that would show an incremental programme is progressing.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['refactoring-and-technical-debt', 'modularity-coupling-cohesion'],
    related: ['architecture-basics', 'online-schema-migration'],
    resources: [{ kind: 'primer', id: 'architecture-ddd/styles-evolution' }],
    assessments: [
      { kind: 'question', id: 'arch-styles-004', objective: 'im-seams', dimensions: ['recognition'] },
      { kind: 'question', id: 'arch-styles-005', objective: 'im-seams', dimensions: ['application'] },
      { kind: 'question', id: 'patterns-applied-005', objective: 'im-seams', dimensions: ['application'] },
      { kind: 'question', id: 'arch-styles-002', objective: 'im-strangler', dimensions: ['application'] },
      { kind: 'question', id: 'arch-styles-007', objective: 'im-data', dimensions: ['application'] },
      { kind: 'question', id: 'arch-boundaries-010', objective: 'im-strangler', dimensions: ['application', 'transfer', 'communication'] },
      { kind: 'question', id: 'arch-styles-009', objective: 'im-exit', dimensions: ['application', 'communication'] },
      { kind: 'design', id: 'design-monolith-migration', objective: 'im-data', dimensions: ['application', 'communication'] },
    ],
    readings: [
      { title: 'Martin Fowler: Strangler Fig Application', url: 'https://martinfowler.com/bliki/StranglerFigApplication.html', kind: 'article' },
      { title: 'Martin Fowler: Branch By Abstraction', url: 'https://martinfowler.com/bliki/BranchByAbstraction.html', kind: 'article' },
      { title: 'Ian Cartwright, Rob Horn and James Lewis: Patterns of Legacy Displacement', url: 'https://martinfowler.com/articles/patterns-legacy-displacement/', kind: 'article' },
      { title: 'Working Effectively with Legacy Code (Michael Feathers)', kind: 'book', locator: 'Chapter 13, I Need to Make a Change, but I Don\u2019t Know What Tests to Write (characterization tests)' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Objectives and assessment mapping checked by an independent model in two passes; book locator checked against the published table of contents. No human expert review. The last corrections (round 2) were applied by the coordinator as the reviewer specified and were not re-read by the reviewer.',
      fingerprint: '3c834d390237d9b0',
    },
  },
  {
    id: 'bounded-context',
    title: 'Bounded contexts and context mapping',
    aliases: ['bounded context', 'ubiquitous language', 'context map', 'anti-corruption layer', 'strategic DDD', 'subdomain', 'core domain'],
    domain: 'software-engineering',
    summary:
      'A bounded context is the part of a system within which one domain model and its ubiquitous language apply consistently, so the same word may mean different things in different contexts. A context map makes the relationships between contexts explicit, for example customer-supplier, conformist, shared kernel or an anti-corruption layer.',
    modules: [
      { module: 'architecture-ddd', subtopic: 'boundaries' },
      { module: 'architecture-ddd', subtopic: 'styles-evolution' },
    ],
    objectives: [
      {
        id: 'bc-language',
        level: 2,
        text: 'Explain a bounded context as the scope of one model and its language, recognise one shared class that serves several contexts using the same word differently, and tell a context boundary from a deployment unit.',
        relevance: 'essential',
      },
      {
        id: 'bc-context-map',
        level: 3,
        text: 'Name the relationship between two contexts on a context map (customer-supplier, conformist, shared kernel, open host service, anti-corruption layer, separate ways) and choose an anti-corruption layer when an upstream model must not leak.',
        relevance: 'expected',
      },
      {
        id: 'bc-draw',
        level: 4,
        text: 'Draw context boundaries for a domain from its language, capabilities and invariants, give each context sole ownership of its data, and justify what stays together.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['modularity-coupling-cohesion'],
    related: ['aggregate', 'architecture-basics', 'incremental-modernization'],
    resources: [
      { kind: 'primer', id: 'architecture-ddd/boundaries' },
      { kind: 'flashcard', id: 'concept-arch-distributed-monolith' },
      { kind: 'flashcard', id: 'concept-arch-domain-vs-integration-event' },
    ],
    assessments: [
      { kind: 'question', id: 'arch-boundaries-011', objective: 'bc-language', dimensions: ['recognition'] },
      { kind: 'question', id: 'arch-boundaries-002', objective: 'bc-language', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'arch-boundaries-003', objective: 'bc-context-map', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'arch-boundaries-001', objective: 'bc-draw', dimensions: ['application', 'communication'] },
    ],
    readings: [
      { title: 'Martin Fowler: BoundedContext', url: 'https://martinfowler.com/bliki/BoundedContext.html', kind: 'article' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 14, Maintaining Model Integrity (bounded context, context map)' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: 'f36e3a196c5c718a',
    },
  },
  {
    id: 'aggregate',
    title: 'Aggregates, entities and value objects',
    aliases: ['aggregate root', 'DDD aggregate', 'value object', 'entity', 'invariant', 'consistency boundary', 'tactical DDD'],
    domain: 'software-engineering',
    summary:
      'An aggregate is a cluster of domain objects changed as one unit and reached only through its root, which enforces the invariants that must hold after every change. Entities inside it have identity; value objects are immutable and compared by value. Other aggregates are referenced by identity, and one transaction normally changes one aggregate.',
    modules: [{ module: 'architecture-ddd', subtopic: 'tactical-ddd' }],
    objectives: [
      {
        id: 'agg-building-blocks',
        level: 2,
        text: 'Distinguish an entity, compared by identity, from an immutable value object compared by its values, and place a rule in the right building block (value object, aggregate method, domain service, application service).',
        relevance: 'essential',
      },
      {
        id: 'agg-invariants',
        level: 2,
        text: 'Enforce an invariant in an aggregate root: route every change through the root, expose no mutable internals, derive totals instead of storing them, and leave the aggregate unchanged when a command is refused.',
        relevance: 'essential',
      },
      {
        id: 'agg-boundary',
        level: 3,
        text: 'Draw an aggregate boundary around the invariants that must hold in one transaction, reference other aggregates by identity, and coordinate rules that span aggregates with events or an explicit process.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['encapsulation-and-abstraction'],
    related: ['bounded-context', 'optimistic-locking', 'transactional-outbox'],
    resources: [
      { kind: 'primer', id: 'architecture-ddd/tactical-ddd' },
      { kind: 'flashcard', id: 'concept-arch-entity-vs-value-object' },
    ],
    assessments: [
      { kind: 'question', id: 'arch-tactical-004', objective: 'agg-building-blocks', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'arch-tactical-002', objective: 'agg-building-blocks', dimensions: ['recognition', 'application'] },
      { kind: 'exercise', id: 'exercise-py-order-aggregate', objective: 'agg-invariants', dimensions: ['application'] },
      { kind: 'question', id: 'arch-tactical-001', objective: 'agg-invariants', dimensions: ['troubleshooting', 'mechanism'] },
      { kind: 'question', id: 'arch-tactical-006', objective: 'agg-invariants', dimensions: ['application'] },
      { kind: 'question', id: 'arch-tactical-007', objective: 'agg-boundary', dimensions: ['recognition', 'application', 'transfer'] },
      { kind: 'question', id: 'arch-tactical-003', objective: 'agg-boundary', dimensions: ['application', 'communication'] },
    ],
    readings: [
      { title: 'Martin Fowler: DDD_Aggregate', url: 'https://martinfowler.com/bliki/DDD_Aggregate.html', kind: 'article' },
      { title: 'Vaughn Vernon: Effective Aggregate Design, parts I to III', url: 'https://www.dddcommunity.org/library/vernon_2011/', kind: 'article' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 6, The Life Cycle of a Domain Object: Aggregates' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: '3f4cea2b2b446fe2',
    },
  },
])
