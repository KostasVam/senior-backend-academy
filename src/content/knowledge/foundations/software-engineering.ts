/**
 * Foundations checklist: software-engineering.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('software-engineering', [
  {
    id: 'requirements',
    title: 'Requirements',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'sysdesign-estimation-004' },
        { kind: 'question', id: 'leadership-collab-005' },
        { kind: 'question', id: 'sysdesign-estimation-008' },
        { kind: 'question', id: 'leadership-ownership-003' },
        { kind: 'primer', id: 'system-design/requirements-estimation' },
        { kind: 'flashcard', id: 'concept-sysdesign-non-functional-requirements' },
      ],
      note: 'Non-functional requirements and clarifying vague requests are covered; functional requirement writing, acceptance criteria and traceability are not.',
    },
    concepts: ['requirements-and-nfrs'],
  },
  {
    id: 'modularity',
    title: 'Modularity',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'arch-boundaries-011' },
        { kind: 'question', id: 'arch-principles-004' },
        { kind: 'question', id: 'arch-styles-003' },
        { kind: 'primer', id: 'architecture-ddd/design-principles' },
        { kind: 'primer', id: 'architecture-ddd/styles-evolution' },
      ],
      note: 'Modular monolith versus microservices and module boundaries are assessed; information hiding, interfaces and package structure at code level are not.',
    },
    concepts: ['modularity-coupling-cohesion'],
  },
  {
    id: 'coupling-and-cohesion',
    title: 'Coupling and cohesion',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'arch-principles-004' },
        { kind: 'question', id: 'arch-boundaries-006' },
        { kind: 'question', id: 'arch-boundaries-008' },
        { kind: 'question', id: 'arch-boundaries-011' },
        { kind: 'primer', id: 'architecture-ddd/design-principles' },
        { kind: 'flashcard', id: 'concept-arch-distributed-monolith' },
      ],
      note: 'The primer defines both terms and items test coupling via duplication, change coupling and synchronous calls; cohesion itself is less directly tested.',
    },
    concepts: ['modularity-coupling-cohesion'],
  },
  {
    id: 'separation-of-concerns',
    title: 'Separation of concerns',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'arch-styles-001' },
        { kind: 'question', id: 'arch-principles-003' },
        { kind: 'question', id: 'patterns-applied-007' },
        { kind: 'question', id: 'arch-styles-010' },
        { kind: 'primer', id: 'architecture-ddd/styles-evolution' },
        { kind: 'flashcard', id: 'concept-spring-filter-interceptor-aop' },
      ],
      note: 'Layering, hexagonal dependency direction and SRP are assessed; the principle itself and cross-cutting concerns in plain code are not stated as a topic.',
    },
    concepts: ['modularity-coupling-cohesion'],
  },
  {
    id: 'solid',
    title: 'SOLID',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'arch-principles-003' },
        { kind: 'question', id: 'arch-principles-002' },
        { kind: 'question', id: 'arch-principles-001' },
        { kind: 'question', id: 'arch-principles-006' },
        { kind: 'question', id: 'arch-principles-005' },
        { kind: 'question', id: 'java-contracts-008' },
        { kind: 'primer', id: 'architecture-ddd/design-principles' },
        { kind: 'flashcard', id: 'concept-java-equals-getclass-instanceof' },
      ],
      note: 'All five principles are matched, with LSP, DIP and composition explored in depth; the primer explains them and the cost of over-abstraction.',
    },
    concepts: ['solid-principles'],
  },
  {
    id: 'design-patterns',
    title: 'Design patterns',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'patterns-creational-004' },
        { kind: 'question', id: 'patterns-creational-001' },
        { kind: 'question', id: 'patterns-applied-006' },
        { kind: 'question', id: 'patterns-behavioral-004' },
        { kind: 'question', id: 'patterns-behavioral-001' },
        { kind: 'question', id: 'patterns-creational-003' },
        { kind: 'primer', id: 'design-patterns/creational-structural' },
        { kind: 'primer', id: 'design-patterns/behavioral' },
        { kind: 'primer', id: 'design-patterns/applied-judgement' },
        { kind: 'flashcard', id: 'concept-patterns-wrapper-intent' },
        { kind: 'flashcard', id: 'concept-patterns-state-vs-strategy' },
      ],
      note: 'Creational, structural and behavioural patterns are widely covered including identification and misuse; two primers are still marked draft.',
    },
    concepts: ['design-patterns-intent'],
  },
  {
    id: 'version-control',
    title: 'Version control',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'arch-boundaries-006' },
        { kind: 'question', id: 'arch-styles-005' },
      ],
      note: 'Version history is only used to read change coupling and trunk-based development appears in a branch-by-abstraction item; branching models, merging and history are not taught.',
    },
    concepts: ['git-version-control'],
  },
  {
    id: 'git-fundamentals',
    title: 'Git fundamentals',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Commits, branches, merge versus rebase, resetting and conflict resolution are not assessed or explained.',
    },
    concepts: ['git-version-control'],
  },
  {
    id: 'code-reviews',
    title: 'Code reviews',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'leadership-collab-002' },
        { kind: 'question', id: 'arch-principles-006' },
        { kind: 'question', id: 'python-functions-040' },
        { kind: 'question', id: 'java-contracts-040' },
        { kind: 'primer', id: 'leadership/collaboration-influence' },
        { kind: 'flashcard', id: 'concept-leadership-review-comments' },
      ],
      note: 'Review feedback is covered behaviourally and review-style bug-finding items exist; review process, size of changes and checklists are not.',
    },
    concepts: ['code-review'],
  },
  {
    id: 'refactoring',
    title: 'Refactoring',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'patterns-applied-005' },
        { kind: 'question', id: 'arch-styles-005' },
        { kind: 'question', id: 'arch-styles-009' },
        { kind: 'question', id: 'leadership-delivery-005' },
        { kind: 'primer', id: 'architecture-ddd/styles-evolution' },
      ],
      note: 'Small-step refactoring under characterization tests and branch by abstraction are covered; code smells and common refactoring moves are not.',
    },
    concepts: ['refactoring-and-technical-debt'],
  },
  {
    id: 'technical-debt',
    title: 'Technical debt',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'leadership-ownership-004' },
        { kind: 'question', id: 'leadership-delivery-003' },
        { kind: 'primer', id: 'leadership/delivery-incidents' },
        { kind: 'flashcard', id: 'concept-arch-technical-debt-quadrant' },
      ],
      note: 'Debt classification, payback arithmetic and balancing debt against features are covered; identifying debt in code is not.',
    },
    concepts: ['refactoring-and-technical-debt'],
  },
  {
    id: 'software-architecture-fundamentals',
    title: 'Software architecture fundamentals',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'arch-styles-006' },
        { kind: 'question', id: 'arch-styles-001' },
        { kind: 'question', id: 'arch-boundaries-011' },
        { kind: 'question', id: 'arch-styles-003' },
        { kind: 'question', id: 'arch-principles-001' },
        { kind: 'primer', id: 'architecture-ddd/styles-evolution' },
        { kind: 'primer', id: 'architecture-ddd/boundaries' },
        { kind: 'flashcard', id: 'concept-arch-adr' },
        { kind: 'design', id: 'design-monolith-migration' },
      ],
      note: 'ADRs, hexagonal and layered styles, modular monolith and trade-offs are covered; quality attributes and architecture views are not.',
    },
    concepts: ['architecture-basics', 'bounded-context', 'aggregate'],
  },
  {
    id: 'dependency-management',
    title: 'Dependency management',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'infra-delivery-009' },
        { kind: 'question', id: 'infra-delivery-007' },
        { kind: 'primer', id: 'infrastructure/delivery-cloud' },
      ],
      note: 'Dependency pinning and supply-chain risk appear in advanced CI items; semantic versioning, lockfiles, transitive conflicts and updates are not assessed.',
    },
    deferred:
      'Not covered: no foundational content exists (only advanced pinning and supply-chain items). Missing: semantic versioning, lockfiles, transitive conflicts, update policy. Kept out of this bounded batch; it needs a concept, a lesson and new questions.',
  },
  {
    id: 'build-systems',
    title: 'Build systems',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'infra-delivery-009' },
        { kind: 'question', id: 'infra-containers-008' },
        { kind: 'primer', id: 'infrastructure/delivery-cloud' },
      ],
      note: 'Build-once artifact promotion and build secrets in images are advanced; Maven/Gradle, reproducible builds and build stages are not assessed.',
    },
    deferred:
      'Not covered: no foundational content exists (only advanced artifact-promotion and image-secret items). Missing: build stages, Maven/Gradle lifecycles, reproducible builds. Kept out of this bounded batch; it needs a concept, a lesson and new questions.',
  },
  {
    id: 'ci-cd-fundamentals',
    title: 'CI/CD fundamentals',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'infra-delivery-001' },
        { kind: 'question', id: 'infra-delivery-002' },
        { kind: 'question', id: 'infra-delivery-009' },
        { kind: 'question', id: 'infra-delivery-007' },
        { kind: 'question', id: 'infra-delivery-008' },
        { kind: 'primer', id: 'infrastructure/delivery-cloud' },
        { kind: 'flashcard', id: 'concept-infra-surge-unavailable' },
      ],
      note: 'Release strategies, rolling updates and pipeline design/security are covered; continuous integration basics (stages, fast feedback, trunk merges) have no foundational item.',
    },
    deferred:
      'Not covered: existing items teach release strategies and pipeline security, not CI itself. Missing: build and test stages, fast feedback, merging to trunk often. Kept out of this bounded batch; it needs a concept, a lesson and new questions.',
  },
])
