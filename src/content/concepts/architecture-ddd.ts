import { defineConcepts } from '@/content/define'

export default defineConcepts('architecture-ddd', [
  {
    id: 'concept-arch-entity-vs-value-object',
    subtopic: 'tactical-ddd',
    front: 'How do you decide whether a domain concept is an entity or a value object?',
    back: 'Ask whether identity matters. An **entity** is the same thing while its attributes change, and is compared by id. A **value object** has no identity: it is immutable, compared by its attributes and replaced as a whole (`Money`, `DateRange`, `Address` in most models). The same concept can be an entity in one bounded context and a value in another.',
    tags: ['entity', 'value-object'],
  },
  {
    id: 'concept-arch-domain-vs-integration-event',
    subtopic: 'tactical-ddd',
    front: 'What separates a domain event from an integration event?',
    back: 'A **domain event** is a fact inside one bounded context, expressed in its internal model and free to change with it. An **integration event** is a published contract for other contexts: versioned, minimal, and delivered durably after commit. Translate one into the other at the boundary, so consumers never depend on the internal model.',
    tags: ['domain-events', 'integration-events'],
  },
  {
    id: 'concept-arch-distributed-monolith',
    subtopic: 'boundaries',
    front: 'What is a distributed monolith, and what are its usual causes?',
    back: 'A set of services that must still be changed and released together: the costs of distribution without independent deployability. Usual causes: a shared database, a shared library containing domain classes, long synchronous call chains, and boundaries drawn around entities or layers instead of capabilities.',
    tags: ['distributed-monolith', 'service-boundaries'],
  },
  {
    id: 'concept-arch-cqrs-without-event-sourcing',
    subtopic: 'styles-evolution',
    front: 'Does CQRS require event sourcing?',
    back: 'No. **CQRS** separates the model used for writes from the model used for reads; the read side can be a replica, a view or a projection updated from state changes. **Event sourcing** stores events as the source of truth for the write side. It adds event versioning, projection rebuilds, snapshots and harder data erasure, so adopt it only where the history itself is a requirement.',
    tags: ['cqrs', 'event-sourcing'],
  },
  {
    id: 'concept-arch-adr',
    subtopic: 'styles-evolution',
    front: 'What does an architecture decision record (ADR) contain, and how is it changed later?',
    back: 'One decision per short document: **context** (the forces at the time), **decision**, **status** (proposed, accepted, superseded) and **consequences**, including the negative ones. Alternatives considered are usually listed. An accepted ADR is not edited when the decision changes; a new ADR supersedes it, so the reasoning history is preserved.',
    tags: ['adr', 'decision-making'],
  },
  {
    id: 'concept-arch-technical-debt-quadrant',
    subtopic: 'styles-evolution',
    front: 'How does the technical debt quadrant classify debt?',
    back: 'Along two axes: **deliberate or inadvertent**, and **prudent or reckless**. Deliberate and prudent: "we ship now and accept the consequences knowingly". Deliberate and reckless: "we have no time for design". Inadvertent and reckless: not knowing better. Inadvertent and prudent: "now we know how we should have built it". Only the deliberate and prudent kind is a conscious trade with a plan to repay it.',
    tags: ['technical-debt'],
  },
])
