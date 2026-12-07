import { defineLessons } from '../define'

/**
 * Part 4.1: relations, functions, equivalence relations, orders and graphs, taught through the
 * places a backend engineer meets them: hash and shard functions, the equals and compareTo
 * contracts, record grouping, and dependency ordering. Practice reuses existing mapped items.
 */
export default defineLessons([
  {
    id: 'math-relations-orders-and-graphs',
    title: 'Relations, functions, orders and graphs in backend code',
    objectives: [
      { concept: 'relations-functions-orders', objective: 'rel-function' },
      { concept: 'relations-functions-orders', objective: 'rel-equivalence' },
      { concept: 'relations-functions-orders', objective: 'rel-order' },
      { concept: 'relations-functions-orders', objective: 'rel-comparator' },
      { concept: 'graph-fundamentals', objective: 'graph-vocabulary' },
      { concept: 'graph-fundamentals', objective: 'graph-dag-ordering' },
    ],
    level: 2,
    prerequisites: ['set-operations'],
    minutes: 55,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['set-operations'],
      },
      {
        id: 'relations-explained',
        type: 'explanation',
        title: 'Relations and functions',
        depths: {
          refresher: [
            '- A **relation** from A to B is a set of pairs (a, b). A database table is a relation: each row is a tuple, and the table is the set (bag) of them.',
            '- A **function** is a relation where every input appears in exactly one pair. Many inputs may share an output; one input may not have two.',
            '- **Injective** (one-to-one): different inputs give different outputs. **Surjective** (onto): every output is hit. A mapping into fewer outputs than inputs cannot be injective (counting, the pigeonhole argument).',
            '- A hash, a shard rule `hash(id) mod 16` and a bucket index are functions that are not injective. That is why collisions exist.',
          ].join('\n'),
          foundational: [
            'A **relation** between two sets is a set of pairs. “Order o belongs to customer c” is a relation between orders and customers: the pairs (o1, c7), (o2, c7), (o3, c9) and so on. A SQL table with columns (order_id, customer_id) is exactly that, and a foreign key says that every second component must appear in the customers table. Relational algebra, the basis of SQL, is a set of operations on relations: selection, projection, join, union, difference.',
            '',
            'A **function** f from A to B is a relation in which each element of A is the first component of exactly one pair. “The customer of an order” is a function (an order has one customer). “The orders of a customer” is not: a customer may have several. Functions may map many inputs to the same output.',
            '',
            'Two properties classify a function:',
            '',
            '- **Injective** (one-to-one): f(a) = f(b) implies a = b. No two inputs share an output. A primary key lookup, a user id to account row, is meant to be injective.',
            '- **Surjective** (onto): every element of B is the output for some input.',
            '',
            'If the input set is larger than the output set, the function cannot be injective: with 40 million customer ids and 16 shards, some shards must hold many customers. This counting argument is why **every hash table has collisions** and why a hash of a long value can never serve as its identifier. A function that is both injective and surjective is a **bijection**, and has an inverse: encoding and decoding of a base-62 id is one.',
            '',
            'The **composition** of functions applies one after another: shard(hash(customerId)). If the first is not injective the composition cannot be either, and information discarded early cannot be recovered later.',
            '',
            '**Common misconceptions.** Believing that two inputs sharing an output makes the rule “not a function”; believing that a deterministic hash is one-to-one; thinking a good spread means distinct outputs.',
          ].join('\n'),
          production: [
            '- Uniqueness never comes from a reduction into a small range: keep a unique key beside any hash, bucket or shard.',
            '- Keep mappings between layers explicit as functions with a stated domain: id to shard, event to partition, key to bucket. State whether it must be stable (same input, same output over time) and what happens when the output range changes.',
            '- Check that a mapping you rely on being reversible (encoding, ids to slugs) is a bijection.',
          ].join('\n'),
        },
        simplifications: [
          'Only finite sets are considered, and relations between two sets rather than n-ary relations.',
          'Relational algebra is named without its operators being defined.',
        ],
      },
      {
        id: 'equivalence-orders-explained',
        type: 'explanation',
        title: 'Equivalence relations and orders',
        depths: {
          refresher: [
            '- A relation on a set can be **reflexive** (a R a), **symmetric** (a R b implies b R a), **antisymmetric** (a R b and b R a imply a = b) and **transitive** (a R b and b R c imply a R c).',
            '- **Equivalence relation** = reflexive + symmetric + transitive. It partitions the set into **equivalence classes**. The `equals` contract is exactly this, and so is “belongs to the same connected group”.',
            '- **Partial order** = reflexive + antisymmetric + transitive. Some pairs are **incomparable**. A **total order** also compares every pair. A dependency graph is a partial order; a **topological sort** extends it to a total order.',
            '- A `compareTo` or `Comparator` must be a valid total order: antisymmetric in sign, transitive, and ideally consistent with `equals`.',
          ].join('\n'),
          foundational: [
            'Take a relation R on a set. Four properties are worth knowing:',
            '',
            '- **Reflexive**: every element is related to itself.',
            '- **Symmetric**: if a R b then b R a.',
            '- **Antisymmetric**: if a R b and b R a then a and b are the same element.',
            '- **Transitive**: if a R b and b R c then a R c.',
            '',
            'An **equivalence relation** has the first, second and fourth. Equality, “same bucket” and “congruent modulo 3” are examples. Every equivalence relation splits the set into disjoint **equivalence classes**: modulo 3 on 1 to 12 gives {1, 4, 7, 10}, {2, 5, 8, 11} and {3, 6, 9, 12}. Java’s `Object.equals` is required to be reflexive, symmetric and transitive: when a subclass compares extra fields, `parent.equals(child)` can be true while `child.equals(parent)` is false, which breaks symmetry, and mixing subclasses can break transitivity.',
            '',
            'A relation like “shares an email or phone number with” is reflexive and symmetric but **not transitive**: A shares an email with B and B shares a phone with C, yet A and C may share nothing. To group customers you take its **transitive closure**, the smallest equivalence relation containing it. A union-find structure computes the classes in near-linear time, and so does a graph search over the records and their contact values.',
            '',
            'A **partial order** is reflexive, antisymmetric and transitive. “Divides” on 1 to 12 is one: 2 divides 4 and 4 divides 8, but 4 and 6 are **incomparable** (neither divides the other). A **total order** compares every pair, like ≤ on numbers. A dependency graph defines a partial order (a service comes after its dependencies) and leaves independent services unordered. A **topological sort** produces a total order consistent with it, usually in many ways.',
            '',
            'Sorting needs a total order. A comparator must satisfy: the sign of `compare(a, b)` is the opposite of `compare(b, a)`, it is transitive, and ties behave consistently. Writing `(int) (a - b)` breaks transitivity when the subtraction overflows, and a tie-breaking rule that is inconsistent with `equals` makes a `TreeSet` and a `HashSet` disagree.',
            '',
            '**Common misconceptions.** Treating “related” as automatically transitive; assuming any ordering rule can be used with sort; believing a topological order is unique.',
          ].join('\n'),
          production: [
            '- When you write `equals`, check the three properties explicitly, particularly across subclasses. Prefer final value classes.',
            '- For record linkage, deduplication or connected users, define the “same” relation, take its transitive closure with union-find, and decide what to do with chains that connect people who should not be merged.',
            '- A comparator that is not a total order can throw (“Comparison method violates its general contract”) or silently mis-sort on large inputs.',
            '- Treat build, deploy and migration steps as a partial order: run independent steps in parallel, and report a cycle as a configuration error.',
          ].join('\n'),
        },
        simplifications: [
          'Strict orders (irreflexive, such as <) and preorders are not discussed.',
          'The transitive closure is described as a goal; algorithms for it are only named.',
        ],
      },
      {
        id: 'relation-properties-table',
        type: 'diagram',
        title: 'Which properties each relation has',
        purpose:
          'Notice how the properties sort the relations: the same bucket is an equivalence relation, divides is a partial order, ≤ is a total order, and shares-a-contact has symmetry but not transitivity, so it is neither and needs a closure.',
        exhibit: {
          id: 'relation-properties',
          kind: 'table',
          title: 'Four relations and their properties',
          columns: ['Relation', 'Reflexive', 'Symmetric', 'Antisymmetric', 'Transitive', 'What it is'],
          rows: [
            ['same hash bucket', 'yes', 'yes', 'no', 'yes', 'equivalence relation'],
            ['x divides y (positive integers)', 'yes', 'no', 'yes', 'yes', 'partial order'],
            ['x ≤ y (numbers)', 'yes', 'no', 'yes', 'yes', 'total order'],
            ['shares an email or phone with', 'yes', 'yes', 'no', 'no', 'neither (take the closure)'],
          ],
          caption: 'Checked on small examples with Python 3.11 for the first three rows.',
        },
        alt: 'A table of four relations with columns for reflexive, symmetric, antisymmetric and transitive. Same hash bucket is reflexive, symmetric and transitive but not antisymmetric, so it is an equivalence relation. Divides is reflexive, antisymmetric and transitive but not symmetric, so it is a partial order. Less-or-equal has the same properties as divides and compares every pair, so it is a total order. Shares an email or phone with is reflexive and symmetric but neither antisymmetric nor transitive, so it is neither and needs a transitive closure.',
      },
      {
        id: 'graphs-explained',
        type: 'explanation',
        title: 'Graphs, trees, DAGs and dependency order',
        depths: {
          refresher: [
            '- A **graph** has vertices and edges. Edges are **directed** (A calls B) or undirected. **Degree** counts a vertex’s edges: in-degree and out-degree when directed.',
            '- A **path** follows edges; a **cycle** returns to its start. A graph is **connected** if every vertex reaches every other (ignoring direction).',
            '- A **tree** is connected and acyclic, and has n − 1 edges for n vertices. A **forest** is a set of trees. A **DAG** is a directed graph without directed cycles; it can still have undirected cycles.',
            '- A **topological order** puts every vertex after the vertices it depends on, and exists if and only if there is no directed cycle. Starting every vertex whose dependencies are done, in waves, runs independent work in parallel.',
          ].join('\n'),
          foundational: [
            'A **graph** is a set of vertices joined by edges. In a service call graph the vertices are services and a directed edge A → B means “A calls B”. Other graphs you use daily: foreign keys between tables, links between pages, a build’s dependencies, the follower relation, a network topology.',
            '',
            'Vocabulary: the **degree** of a vertex is its number of edges, split into **in-degree** and **out-degree** when edges are directed. A **path** is a sequence of vertices joined by edges; a **cycle** is a path that returns to its start. A graph is **connected** when every vertex can reach every other, ignoring direction; the maximal connected pieces are its **connected components**.',
            '',
            'A **tree** is a connected graph without cycles. A connected graph on n vertices is a tree exactly when it has n − 1 edges. A **DAG** (directed acyclic graph) has no directed cycle, but it is not necessarily a tree: six services with six calls can form a DAG while the underlying undirected graph still has a cycle (gateway to orders to payments and back to gateway).',
            '',
            '**Topological order.** For a DAG you can list the vertices so that every edge points forward. For dependencies, put each service after the services it needs. Repeatedly start every vertex whose dependencies are all done: each such batch is a **wave** that can run in parallel. If no vertex is ready but some remain, there is a cycle, and the remaining vertices include it: report it as the reason no valid order exists. Python’s `graphlib.TopologicalSorter` does exactly this and raises `CycleError`.',
            '',
            '**Common misconceptions.** Confusing a DAG with a tree; believing there is one correct build order; believing a graph with no directed cycle has no cycle at all.',
          ].join('\n'),
          production: [
            '- Check for cycles before executing a plan (deployments, migrations, workflows, spreadsheet-style recalculation), and fail with the cycle in the message.',
            '- Use a topological order for “what can run now”. Searching a graph (fewest hops, reachability) is covered by the graph-traversal concept.',
            '- Locks and waits form a graph too: a cycle in the wait-for graph is a deadlock.',
            '- Graph size matters: store sparse graphs as adjacency lists (vertex to neighbours), not as a vertex-by-vertex matrix.',
          ].join('\n'),
        },
        simplifications: [
          'Weighted graphs, shortest paths with weights and flow are outside this lesson.',
          'Bipartite graphs and graph colouring are not covered.',
        ],
      },
      {
        id: 'worked-topological-waves',
        type: 'worked-example',
        title: 'Worked example: start-up order and waves for six services',
        problem:
          'A manifest lists which services each service calls: gateway calls orders and payments; orders calls inventory, payments and notifications; payments calls ledger. A service may start only after every service it calls is running. Find a start-up order in waves, say how many orders are valid, and say what happens if ledger is changed to call gateway.',
        assumptions: [
          'Edges point from caller to callee, and a callee must start before its caller.',
          'Services in the same wave can start in parallel.',
        ],
        steps: [
          {
            text: 'List the dependencies of each service: gateway needs orders and payments; orders needs inventory, payments and notifications; payments needs ledger; inventory, notifications and ledger need nothing.',
            why: 'The start-up rule is a partial order on services; the lists make it explicit.',
          },
          {
            text: 'Wave 1: start every service with no unfinished dependency: inventory, notifications and ledger.',
            why: 'Nothing is ordered between them, so they can run in parallel.',
            state: 'running: inventory, notifications, ledger',
          },
          {
            text: 'Wave 2: payments (its only dependency, ledger, is running). Orders must wait, because payments is not running yet.',
            why: 'Only vertices whose dependencies are all done are ready.',
            learnerCompletes: true,
            state: 'running: + payments',
          },
          {
            text: 'Wave 3: orders. Wave 4: gateway.',
            why: 'Each remaining service has now all its dependencies running.',
            state: 'waves: {inventory, notifications, ledger}, {payments}, {orders}, {gateway}',
          },
          {
            text: 'Count the valid total orders: inventory, notifications and ledger can come in any relative order, but payments must follow ledger, orders must follow payments, inventory and notifications, and gateway comes last. A brute-force check of all 720 permutations finds 12 valid orders.',
            why: 'It shows that a partial order does not determine one sequence, so “the” start-up order is a choice.',
          },
          {
            text: 'If ledger also calls gateway, then gateway needs orders, orders needs payments, payments needs ledger, and ledger needs gateway. No service in the cycle can ever be ready.',
            why: 'A topological order exists exactly when there is no directed cycle. The tool should report the cycle, not hang.',
          },
        ],
        result:
          'The waves are {inventory, notifications, ledger}, {payments}, {orders}, {gateway}. There are 12 valid total orders. With ledger calling gateway there are none, because gateway, orders, payments and ledger form a directed cycle.',
        incorrectApproach: {
          approach:
            'Starting services in the order they appear in the manifest (gateway first), or treating the graph as a tree and starting the root first.',
          whyItFails:
            'The manifest order says nothing about dependencies, and the dependency direction is the opposite of the call direction: the caller needs the callee running. Gateway first would start it before anything it calls.',
        },
        next: { kind: 'question', id: 'sysdesign-modeling-011' },
      },
      {
        id: 'recall-function',
        type: 'recall',
        title: 'Recall: what kind of mapping is a shard rule',
        item: { kind: 'question', id: 'sysdesign-modeling-009' },
      },
      {
        id: 'apply-equals-contract',
        type: 'application',
        title: 'Application: equals between a class and its subclass',
        item: { kind: 'question', id: 'java-contracts-008' },
      },
      {
        id: 'apply-comparator',
        type: 'application',
        title: 'Application: ordering and hashing a money value',
        item: { kind: 'question', id: 'java-contracts-007' },
      },
      {
        id: 'apply-graph-terms',
        type: 'application',
        title: 'Application: reading a call graph',
        item: { kind: 'question', id: 'sysdesign-modeling-011' },
      },
      {
        id: 'apply-dependency-order',
        type: 'application',
        title: 'Application: ordering a deployment by dependencies',
        item: { kind: 'question', id: 'algorithms-structures-003' },
      },
      {
        id: 'transfer-grouping',
        type: 'transfer',
        title: 'Transfer: from equals to grouping customer records',
        item: { kind: 'question', id: 'algorithms-structures-005' },
        shift:
          'The reflexive, symmetric, transitive checks now apply to a relation defined by shared contact values over millions of records, where only the transitive closure gives the groups.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A function gives each input one output; it is injective only if no two inputs share an output. A mapping into fewer outputs than inputs is never injective, which is why hashes collide.',
          'Equivalence relation = reflexive, symmetric, transitive; it partitions a set into classes. `equals` must be one, and a “shares a contact” rule needs its transitive closure first.',
          'A partial order leaves some pairs incomparable. A dependency graph is one, and a topological sort extends it to a total order, in many ways.',
          'A comparator must be a valid total order: opposite signs when swapped, transitive. Never subtract to compare.',
          'A tree is connected, acyclic and has n − 1 edges; a DAG only forbids directed cycles.',
          'A cycle is the reason no topological order exists; independent services can start in the same wave.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-function',
        'apply-equals-contract',
        'apply-comparator',
        'apply-graph-terms',
        'apply-dependency-order',
        'transfer-grouping',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation'],
      fingerprint: '2b5cc7fef8dfb5a6',
      limitations:
        'Relation properties, modulo classes, the 12 topological orders, waves and the cycle run in Python 3.11; Comparable and graphlib statements checked against fetched docs. Not verified: union-find claims rest on algorithms-structures-005; the TimSort exception text was not checked; the fewest-hops and traversal objective was moved out to graph-traversal.',
    },
  },
])
