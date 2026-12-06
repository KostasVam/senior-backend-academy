import { defineConcepts } from '@/content/define'

export default defineConcepts('design-patterns', [
  {
    id: 'concept-patterns-wrapper-intent',
    subtopic: 'creational-structural',
    front: 'Adapter, Decorator and Proxy all wrap another object. How do you tell them apart?',
    back: 'By intent, visible in the interfaces. **Adapter**: the wrapper has a *different* interface from the wrapped object and converts between them. **Decorator**: *same* interface, adds a responsibility, stackable around any implementation. **Proxy**: *same* interface, controls access to one subject (lazy loading, remoting, security).',
    tags: ['adapter', 'decorator', 'proxy'],
  },
  {
    id: 'concept-patterns-factory-method-vs-abstract-factory',
    subtopic: 'creational-structural',
    front: 'What is the difference between Factory Method and Abstract Factory?',
    back: '**Factory Method** is one overridable method: a subclass decides which single product to create (inheritance). **Abstract Factory** is an object with several creation methods that returns a *family* of related products meant to be used together; swapping the factory object swaps the whole family (composition). Abstract factories are often implemented with factory methods.',
    tags: ['factory-method', 'abstract-factory'],
  },
  {
    id: 'concept-patterns-state-vs-strategy',
    subtopic: 'behavioral',
    front: 'State and Strategy have the same class structure. What distinguishes them?',
    back: 'Who changes the delegate, and why. A **Strategy** is chosen from outside, usually once, and strategies do not know about each other: interchangeable algorithms. A **State** object represents the current condition of the context, and transitions to the next state are triggered by the states or the context as part of normal operation: a state machine.',
    tags: ['state', 'strategy'],
  },
  {
    id: 'concept-patterns-template-method-vs-strategy',
    subtopic: 'behavioral',
    front: 'When do you choose Strategy over Template Method?',
    back: '**Template Method** fixes an algorithm skeleton in a base class and varies steps by **inheritance**: simple, but bound at compile time, one variation axis, and subclasses depend on the base class. **Strategy** varies the step by **composition**: swappable at run time, combinable along several axes, testable alone. Prefer Strategy when variants multiply or need to be combined.',
    tags: ['template-method', 'strategy', 'composition-over-inheritance'],
  },
  {
    id: 'concept-patterns-specification',
    subtopic: 'behavioral',
    front: 'What problem does the Specification pattern solve?',
    back: 'It turns a business rule into an object with `isSatisfiedBy(candidate)`, so rules can be named, reused and combined with `and`, `or` and `not`. The same specification can validate an object, select from a collection, or be translated into a query (as Spring Data JPA `Specification` does). Worth it when rules are combined in many ways; overkill for one fixed condition.',
    tags: ['specification', 'business-rules'],
  },
  {
    id: 'concept-patterns-repository-vs-dao',
    subtopic: 'applied-judgement',
    front: 'How does a Repository differ from a DAO?',
    back: 'A **DAO** abstracts storage for one record type; its vocabulary is CRUD. A **Repository** models a collection of domain aggregates: one per aggregate root, methods named in the domain\'s language, offering only the operations the domain permits. With JPA, the persistence context already acts as the Unit of Work behind either of them.',
    tags: ['repository', 'dao', 'unit-of-work'],
  },
])
