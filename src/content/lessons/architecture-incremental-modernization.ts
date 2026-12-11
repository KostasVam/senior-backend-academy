import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'architecture-incremental-modernization',
    title: 'Incremental modernization: seams, strangler fig and parallel run',
    objectives: [
      { concept: 'incremental-modernization', objective: 'im-seams' },
      { concept: 'incremental-modernization', objective: 'im-strangler' },
      { concept: 'incremental-modernization', objective: 'im-data' },
    ],
    level: 3,
    prerequisites: ['refactoring-and-technical-debt', 'modularity-coupling-cohesion'],
    minutes: 35,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['refactoring-and-technical-debt', 'modularity-coupling-cohesion'],
      },
      {
        id: 'techniques',
        type: 'explanation',
        title: 'Replacing a system while it runs',
        depths: {
          refresher: [
            '- **Characterization tests** pin what the legacy code does today, right or wrong, before you change it.',
            '- A **seam** lets you swap behaviour without editing the callers: **branch by abstraction** inside a codebase, a **facade** or proxy in front of a system.',
            '- **Strangler fig**: route one slice at a time to the new implementation behind the facade, until the old one can be removed.',
            '- An **anti-corruption layer** translates between the legacy model and the new one, so the new model does not inherit the old one\u2019s shape.',
            '- **Data** moves in stages: change data capture or dual writes, a **parallel run** with reconciliation, cut-over, and a rollback path per stage. For the schema steps, see the online schema migration lesson (expand and contract).',
          ].join('\n'),
          foundational: [
            'A full rewrite stops delivery for months, has to rediscover every rule the old system encodes, and is judged all at once at the end. Incremental modernization replaces the system in small steps, each of which goes into production, can be checked, and can be undone. The techniques below are its toolkit.',
            '',
            '**Characterization tests.** Michael Feathers\u2019 term for tests that record what legacy code actually does, including its odd cases, rather than what it should do. They are written before any change and make a change safe to check: if a characterization test fails, you changed behaviour, deliberately or not.',
            '',
            '**Seams.** A seam, in Feathers\u2019 term, is a place where behaviour can be changed without editing in that place; the same idea between systems is a facade or proxy. Inside one codebase, **branch by abstraction** introduces an interface in front of the part to replace, moves all callers to the interface, builds the new implementation behind it, switches (often with a flag), and finally deletes the old implementation. The main branch stays releasable throughout; no long-lived branch is needed. Between systems, the seam is a **facade** or routing proxy in front of the legacy system.',
            '',
            '**Strangler fig.** Martin Fowler\u2019s name for growing the new system around the old one. In its most common form, a facade or proxy in front of the request traffic sends one capability (a slice of URLs, events or use cases) to the new implementation and everything else to the old one. Slices are chosen by value and risk, often starting with a well-bounded one that teaches the team the most. The old system shrinks until it can be switched off.',
            '',
            '**Anti-corruption layer.** The new code still has to exchange data with the old system. A translation layer converts between the legacy model and the new domain model, so legacy names, codes and quirks do not leak into the new design.',
            '',
            '**Moving data.** Data is the hard part, because both systems may need it during the transition and only one may own it at a time.',
            '',
            '- **Change data capture (CDC)** streams the legacy database\u2019s committed changes to the new system. It avoids changing legacy write paths and preserves commit order per row (per key once published to a partitioned log), but couples the new system to the legacy schema.',
            '- **Dual writes** from application code are simpler to start but can diverge when one write fails or when concurrent updates reach the two stores in different orders; they need reconciliation or an outbox.',
            '- A **parallel run** (shadow mode) sends the same inputs to both implementations, keeps the legacy result authoritative, and compares outputs. Differences are investigated until the mismatch rate is acceptable.',
            '- **Cut-over** makes the new system authoritative for one slice, with a defined rollback: what happens to writes made after the switch if you go back?',
            '',
            '**Exit and stopping rules.** Each stage has criteria to proceed (mismatch rate, error budget, performance) and a point after which going back is no longer cheap. Programmes also need a stopping rule: modernization is done when the remaining legacy part costs less to keep than to replace.',
            '',
            '**Common misconceptions.** "Strangler fig means rewriting behind a proxy": the point is releasing slice by slice, not hiding a rewrite. "Branch by abstraction means a feature branch": it is the opposite, all work on the main branch behind an interface. "A parallel run proves the new system right": it proves agreement with the old one, which may itself be wrong; disagreements need a decision. "Parallel run and parallel change are the same": a parallel run compares the outputs of two implementations, while parallel change (expand and contract) evolves an interface or schema compatibly. "Data must always move first": some plans move behaviour first against the shared schema and the data later; the choice depends on how long two codebases may share one schema.',
          ].join('\n'),
        },
        simplifications: [
          'Organisational aspects (funding, team topology, stakeholder communication) are left to the Staff engineering material.',
          'Routing through events rather than requests (event interception and the other transitional architecture in Patterns of Legacy Displacement by Cartwright, Horn and Lewis) is not covered.',
        ],
      },
      {
        id: 'stage-table',
        type: 'diagram',
        title: 'Stages of moving one capability',
        purpose:
          'Follow the authoritative column. It stays legacy until the canary, changes for a few customers at stage 3 and for everyone at stage 4. Stages 1 and 2 can be abandoned with nothing to undo; from stage 3 on, going back has a cost.',
        exhibit: {
          id: 'stages',
          kind: 'table',
          title: 'Moving invoice calculation out of a monolith',
          columns: ['Stage', 'Traffic to new code', 'Authoritative result', 'Leave this stage when', 'Going back means'],
          rows: [
            ['1. Characterize and add a seam', 'none', 'legacy', 'tests pin current behaviour; calls go through the interface', 'nothing to undo'],
            ['2. Shadow (parallel run)', 'all, results discarded', 'legacy', 'mismatches explained and below the agreed rate for two billing cycles', 'turn the shadow off'],
            ['3. Canary cut-over', '5% of customers; legacy keeps calculating them in shadow', 'new for those customers', 'no unexplained mismatches, error budget intact', 'switch the flag back; re-issue affected invoices from the shadowed legacy results'],
            ['4. Full cut-over', 'all', 'new', 'one quarter-end closed without incident', 'costly: legacy no longer has recent data'],
            ['5. Remove legacy code', 'all', 'new', 'no calls to the old path for a month', 'not intended'],
          ],
          caption: 'An illustrative plan; the rates and periods are decisions for the business, not fixed values.',
        },
        alt: 'A table of five stages for moving invoice calculation. In stage one and two the legacy result stays authoritative and going back is free. In stage three, a canary, the new result is authoritative for five percent of customers and going back means switching a flag and re-issuing invoices. In stage four the new system is authoritative for all customers and going back is costly. Stage five removes the legacy code.',
      },
      {
        id: 'worked-parallel-run',
        type: 'worked-example',
        title: 'Worked example: a parallel run that finds a hidden rule',
        problem:
          'A team is moving invoice calculation from a monolith into a new billing service. The new service passed its own tests. Plan the parallel run and decide what to do with its first results: 0.4% of invoices differ, all by one cent.',
        assumptions: [
          'Invoices are issued from the legacy result during the parallel run.',
          'Both implementations can be called with the same inputs for the same period.',
        ],
        steps: [
          {
            text: 'Route every calculation through the seam to both implementations, store both results with the inputs, and keep issuing the legacy result.',
            why: 'Customers are unaffected while you compare; storing inputs makes each difference reproducible.',
          },
          {
            text: 'Classify differences instead of reading them one by one: group by customer type, currency and line count. Here all differing invoices have more than one line and a percentage discount.',
            why: 'A pattern points to a rule, not to noise. One-cent differences usually mean rounding.',
            learnerCompletes: true,
          },
          {
            text: 'Read the legacy code for that case: it rounds each discounted line before summing; the new service rounds the total. Write a characterization test for the legacy behaviour and decide with finance which rule is correct.',
            why: 'The parallel run shows disagreement, not who is right. Matching the legacy rule may be required for consistency with past invoices, or the old rule may be a bug to fix deliberately.',
          },
          {
            text: 'Implement the decided rule, rerun the comparison over the same stored inputs, and move to a canary only when the remaining mismatches are explained.',
            why: 'Each stage has an exit criterion that can be checked; the canary is reversible by switching the flag back.',
          },
        ],
        result:
          'The rounding rule was found before any customer saw a wrong invoice, and is now pinned by a characterization test. The cut-over has a measured mismatch rate and a rollback path.',
        incorrectApproach: {
          approach: 'Switch to the new service once its own test suite passes, and fix differences as customers report them.',
          whyItFails:
            'The new tests encode what the team believed the rules were. Rules that only the legacy code knew, such as per-line rounding, show up as wrong invoices in production, and by then the legacy system no longer holds the recent data needed to compare.',
        },
      },
      {
        id: 'recall-techniques',
        type: 'recall',
        title: 'Recall: naming the techniques',
        item: { kind: 'question', id: 'arch-styles-004' },
      },
      {
        id: 'apply-strangler',
        type: 'application',
        title: 'Application: a strangler extraction',
        item: { kind: 'question', id: 'arch-styles-002' },
      },
      {
        id: 'transfer-shared-tables',
        type: 'transfer',
        title: 'Transfer: other teams read your tables',
        item: { kind: 'question', id: 'arch-boundaries-010' },
        shift:
          'Here other systems integrate directly through the legacy database, so moving ownership of the data also breaks their contracts: plan the stages around them.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Pin behaviour with characterization tests before changing legacy code.',
          'Use seams: branch by abstraction inside a codebase, a facade between systems.',
          'Strangle slice by slice, and protect the new model with an anti-corruption layer.',
          'Move data in stages: CDC or dual writes, a parallel run with reconciliation, cut-over with a rollback path.',
          'Every stage has exit criteria and a point beyond which going back is expensive.',
        ],
      },
    ],
    completion: { attempt: ['recall-techniques', 'apply-strangler', 'transfer-shared-tables'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Fowler\'s Strangler Fig, Branch by Abstraction and Parallel Change pages, Patterns of Legacy Displacement and the table of contents of Feathers\' book; corrections applied and re-checked. The worked example is illustrative, not executed. No human expert review.',
      fingerprint: '35ee7857c02c24eb',
    },
  },
])
