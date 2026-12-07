/** Concept registry: discrete mathematics and logic. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'set-operations',
    title: 'Sets and set operations',
    aliases: ['union', 'intersection', 'set difference', 'multiset', 'bag semantics', 'UNION ALL'],
    domain: 'discrete-math',
    summary:
      'A set is an unordered collection without duplicates, and union, intersection and difference combine sets. SQL tables and query results are bags that can repeat rows, so SQL offers both set-style and duplicate-keeping operators.',
    modules: [{ module: 'databases', subtopic: 'sql-modeling' }],
    objectives: [
      {
        id: 'sets-apply',
        level: 1,
        text: 'Apply union, intersection and difference to small sets, and map them to SQL UNION, INTERSECT and EXCEPT.',
        relevance: 'essential',
      },
      {
        id: 'sets-bags',
        level: 2,
        text: 'Explain that SQL tables and query results are bags rather than sets: UNION removes duplicates while UNION ALL keeps them, and a join can multiply rows.',
        relevance: 'expected',
      },
    ],
    related: ['relational-integrity'],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-010',
        objective: 'sets-apply',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-011',
        objective: 'sets-bags',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Combining Queries (UNION, INTERSECT, EXCEPT)',
        url: 'https://www.postgresql.org/docs/16/queries-union.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: tables as bags and join row multiplication against the cited pages.',
      fingerprint: 'e6e9069cd2db5567',
    },
  },
  {
    id: 'boolean-logic',
    title: "Boolean logic and SQL's three-valued logic",
    aliases: [
      'AND OR NOT',
      'De Morgan',
      "De Morgan's laws",
      'three-valued logic',
      'NULL semantics',
      'unknown',
      'NOT IN with NULL',
    ],
    domain: 'discrete-math',
    summary:
      "Boolean logic combines true and false with AND, OR and NOT, and De Morgan's laws relate a negated compound condition to its parts. SQL adds a third value, unknown, produced by comparisons with NULL, which changes what WHERE keeps.",
    modules: [
      { module: 'databases', subtopic: 'sql-modeling' },
      { module: 'databases', subtopic: 'indexing-plans' },
    ],
    objectives: [
      {
        id: 'logic-evaluate',
        level: 1,
        text: "Negate a compound condition with AND, OR and NOT correctly with De Morgan's laws, flipping each comparison, and recognise which rewritings of a condition are equivalent.",
        relevance: 'essential',
      },
      {
        id: 'logic-sql-null',
        level: 2,
        text: 'Evaluate SQL conditions under three-valued logic: a comparison with NULL is unknown, WHERE keeps only rows where the condition is true, and NOT IN over a list that contains NULL returns no rows.',
        relevance: 'expected',
      },
    ],
    related: ['relational-integrity'],
    assessments: [
      {
        kind: 'question',
        id: 'databases-sql-012',
        objective: 'logic-evaluate',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-sql-002',
        objective: 'logic-sql-null',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'PostgreSQL 16 documentation: Logical Operators',
        url: 'https://www.postgresql.org/docs/16/functions-logical.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Comparison Functions and Operators',
        url: 'https://www.postgresql.org/docs/16/functions-comparison.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Subquery Expressions (NOT IN)',
        url: 'https://www.postgresql.org/docs/16/functions-subquery.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: 'ab72474a9ca0d1a7',
      limitations:
        'Re-reviewed after narrowing logic-evaluate to what databases-sql-012 assesses. De Morgan, boundary negation and three-valued results checked by truth table and SQLite 3.39. Not verified: the PostgreSQL logical-operator, comparison and subquery pages were not re-fetched; evaluating and simplifying chains is taught but not assessed.',
    },
  },
  {
    id: 'counting-and-collisions',
    title: 'Counting and collision probability',
    aliases: [
      'product rule',
      'combinatorics',
      'birthday problem',
      'birthday bound',
      'birthday paradox',
      'ID collisions',
    ],
    domain: 'discrete-math',
    summary:
      'The product rule counts the outcomes of independent choices, which sizes identifier and code spaces. The birthday problem shows that random draws collide long before the space is used up, with probability about n²/(2N) for n draws from N values while that figure is small (the exact probability is 1 minus the chance that all n are distinct, and never exceeds n(n-1)/(2N)).',
    modules: [
      { module: 'system-design', subtopic: 'requirements-estimation' },
      { module: 'system-design', subtopic: 'data-api-modeling' },
      { module: 'distributed-systems', subtopic: 'scaling-topology' },
    ],
    objectives: [
      {
        id: 'count-product-rule',
        level: 1,
        text: 'Count possibilities with the product rule, for example how many distinct codes of length n an alphabet of k characters gives.',
        relevance: 'expected',
      },
      {
        id: 'count-birthday-bound',
        level: 3,
        text: 'Estimate the probability of a collision among n random identifiers drawn from N values with the birthday approximation n²/(2N), valid while the result is small, and size an identifier or short code so that collisions stay negligible.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['probability-basics'],
    related: ['hash-function'],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-estimation-009',
        objective: 'count-product-rule',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-010',
        objective: 'count-birthday-bound',
        dimensions: ['application'],
      },
    ],
    readings: [
      {
        title: 'RFC 9562: Universally Unique IDentifiers (UUIDs), section 5.4 (version 4: 122 random bits)',
        url: 'https://www.rfc-editor.org/rfc/rfc9562.html',
        kind: 'spec',
        locator: 'Section 5.4, UUID Version 4',
      },
      {
        title:
          'Birthday problem: collision probability 1 - e^(-n(n-1)/(2d)), valid for n much smaller than d, and the hash-collision table',
        url: 'https://en.wikipedia.org/wiki/Birthday_problem',
        kind: 'article',
      },
      {
        title:
          "Boole's inequality (the union bound): the probability that at least one event happens is at most the sum of their probabilities",
        url: 'https://en.wikipedia.org/wiki/Boole%27s_inequality',
        kind: 'article',
      },
      {
        title: 'Python library: math.comb and math.perm (ways to choose k of n without and with order)',
        url: 'https://docs.python.org/3.11/library/math.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '1d608f44ee9120b2',
      limitations:
        "Checked: RFC 9562 s5.4 (122 random bits), Python 3.11 math docs (comb, perm), Wikipedia birthday page (n^2/2d rule, 2^32 table). Product rule, exact and approximate probabilities and the union bound n(n-1)/2N run in Python 3.11 (exact never exceeds it for N below 80). Not verified: the Boole's inequality page was not fetched.",
    },
  },
  {
    id: 'probability-basics',
    title: 'Probability: independence, expectation and error rates',
    aliases: [
      'independent events',
      'complement rule',
      'expected value',
      'expectation',
      'at least one failure',
      'geometric distribution',
      'false positive rate',
      'probabilistic data structure',
    ],
    domain: 'discrete-math',
    summary:
      'Probability gives each outcome a number from 0 to 1. For independent events the probabilities multiply, so n attempts with failure chance p give at least one failure with probability 1 - (1-p)^n, and the expected number of tries until a success is 1/p. A Bloom filter trades a bounded false-positive rate for memory.',
    modules: [
      { module: 'system-design', subtopic: 'requirements-estimation' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
      { module: 'distributed-systems', subtopic: 'resilience' },
    ],
    objectives: [
      {
        id: 'prob-independence',
        level: 2,
        text: 'Compute the probability that at least one of n independent attempts fails as 1 - (1-p)^n, and that all n independent replicas fail as p^n, and say when independence is a poor assumption.',
        relevance: 'expected',
      },
      {
        id: 'prob-expectation',
        level: 2,
        text: 'Compute an expected value, including the expected number of attempts until a success of probability p (1/p), and add expected costs with linearity of expectation.',
        relevance: 'expected',
      },
      {
        id: 'prob-approximate',
        level: 3,
        text: 'Explain that a probabilistic structure such as a Bloom filter trades a bounded false-positive probability for memory, that it has false positives but no false negatives, and why an error rate is not a per-answer guarantee.',
        relevance: 'advanced',
      },
    ],
    related: ['counting-and-collisions', 'retries-backoff', 'hash-function'],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-estimation-011',
        objective: 'prob-independence',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-013',
        objective: 'prob-expectation',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-003',
        objective: 'prob-approximate',
        dimensions: ['mechanism', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Independence (probability theory): P(A and B) = P(A) P(B)',
        url: 'https://en.wikipedia.org/wiki/Independence_(probability_theory)',
        kind: 'article',
      },
      {
        title: 'Expected value: definition, linearity, mean of the geometric distribution',
        url: 'https://en.wikipedia.org/wiki/Expected_value',
        kind: 'article',
      },
      {
        title: 'Bloom filter: false positives but no false negatives, false-positive probability, bits per element',
        url: 'https://en.wikipedia.org/wiki/Bloom_filter',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: '1d307873d426bf22',
      limitations:
        'Checked by computation: fan-out and complement probabilities, expected tries 1/p (series and 200,000-run simulation), a Bloom filter simulation (0 false negatives, 1.0% false positives at 9.585 bits per element, 7 hashes). Not verified: the three Wikipedia readings were not fetched; linearity of expectation and p^n for replicas were not computed; HyperLogLog is not in scope.',
    },
  },
  {
    id: 'relations-functions-orders',
    title: 'Relations, functions, equivalence relations and orders',
    aliases: [
      'injective',
      'surjective',
      'one-to-one',
      'onto',
      'equivalence relation',
      'equivalence class',
      'reflexive symmetric transitive',
      'partial order',
      'total order',
      'antisymmetric',
      'topological order',
    ],
    domain: 'discrete-math',
    summary:
      'A relation is a set of pairs; a function is a relation that gives every input exactly one output, and may be injective, surjective or neither. A reflexive, symmetric and transitive relation splits a set into equivalence classes; a reflexive, antisymmetric and transitive relation is a partial order, which leaves some elements incomparable.',
    modules: [
      { module: 'java-jvm', subtopic: 'object-contracts' },
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'system-design', subtopic: 'data-api-modeling' },
    ],
    objectives: [
      {
        id: 'rel-function',
        level: 1,
        text: 'Describe a relation as a set of pairs and a function as a relation with exactly one output per input, and decide whether a mapping such as a hash or a key-to-shard rule is injective, surjective or neither.',
        relevance: 'expected',
      },
      {
        id: 'rel-equivalence',
        level: 3,
        text: 'Check reflexivity, symmetry and transitivity of a relation such as equals or shares-a-contact-value, find where an implementation breaks one, and use equivalence classes to group records.',
        relevance: 'expected',
      },
      {
        id: 'rel-order',
        level: 2,
        text: 'Explain that a dependency graph is a partial order that leaves independent items unordered, and that a topological sort extends it to one of many total orders.',
        relevance: 'expected',
      },
      {
        id: 'rel-comparator',
        level: 2,
        text: 'Check that a comparator is a valid total order consistent with equals: opposite signs when the arguments are swapped, transitive, and never computed by subtraction.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['set-operations'],
    related: ['object-equality-hashing', 'hash-function', 'graph-fundamentals'],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-modeling-009',
        objective: 'rel-function',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-008',
        objective: 'rel-equivalence',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-005',
        objective: 'rel-equivalence',
        dimensions: ['recognition', 'application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'java-contracts-007',
        objective: 'rel-comparator',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-003',
        objective: 'rel-order',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Java SE 17 API: Object.equals (reflexive, symmetric, transitive, consistent)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Object.html',
        kind: 'official',
      },
      {
        title: 'Java SE 17 API: Comparable (antisymmetry of sign, transitivity, consistency with equals)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Comparable.html',
        kind: 'official',
      },
      {
        title:
          'Python library: graphlib (topological order; a complete order exists if and only if the graph is acyclic)',
        url: 'https://docs.python.org/3.11/library/graphlib.html',
        kind: 'official',
      },
      {
        title: 'Injective function: distinct inputs give distinct outputs',
        url: 'https://en.wikipedia.org/wiki/Injective_function',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '74033816d4124d69',
      limitations:
        'Checked: Comparable Javadoc (sign antisymmetry, transitivity, consistency with equals) and graphlib docs fetched; relation properties, classes modulo 3 and topological orders run in Python 3.11; equals asymmetry rests on java-contracts-008 (executed earlier). Not verified: Object.equals Javadoc and the injective-function page were not fetched; rel-order rests on one open item.',
    },
  },
  {
    id: 'graph-fundamentals',
    title: 'Graphs: vertices, edges, paths, cycles, DAGs and trees',
    aliases: [
      'directed graph',
      'undirected graph',
      'DAG',
      'tree',
      'degree',
      'connected component',
      'dependency graph',
      'topological sort',
      'adjacency list',
    ],
    domain: 'discrete-math',
    summary:
      'A graph is a set of vertices joined by edges, which may be directed. Degree, paths, cycles, connectivity, trees and directed acyclic graphs describe its shape, and many backend problems (dependencies, call graphs, grouping, routing) are graph problems in disguise.',
    modules: [{ module: 'algorithms', subtopic: 'core-structures' }],
    objectives: [
      {
        id: 'graph-vocabulary',
        level: 1,
        text: 'Classify a graph by direction, cycles and connectivity, give the in-degree and out-degree of a vertex, and recognise a tree (connected, acyclic, n-1 edges), a forest and a DAG.',
        relevance: 'expected',
      },
      {
        id: 'graph-dag-ordering',
        level: 3,
        text: 'Order the vertices of a DAG so that every edge points forward, schedule dependent work in parallel waves, and report a cycle as the reason no valid order exists.',
        relevance: 'expected',
      },
    ],
    related: ['relations-functions-orders', 'deadlock', 'binary-search-tree', 'graph-traversal'],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-modeling-011',
        objective: 'graph-vocabulary',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-003',
        objective: 'graph-dag-ordering',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Python library: graphlib (topological order, CycleError, ready nodes in waves)',
        url: 'https://docs.python.org/3.11/library/graphlib.html',
        kind: 'official',
      },
      {
        title: 'Tree (graph theory): connected and acyclic, n-1 edges, forests',
        url: 'https://en.wikipedia.org/wiki/Tree_(graph_theory)',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: 'aa3a237a9e65179e',
      limitations:
        "Checked: graphlib docs fetched (order exists iff acyclic, CycleError, ready waves); degrees, 6 vertices and 6 edges, the 12 valid orders, waves and the ledger cycle run in Python 3.11. Not verified: Wikipedia's tree page was not fetched (n-1 edges is standard); traversal objective moved to graph-traversal.",
    },
  },
  {
    id: 'loop-invariants-and-induction',
    title: 'Proof by induction and invariants of components',
    aliases: [
      'induction',
      'proof by induction',
      'base case',
      'inductive step',
      'precondition',
      'postcondition',
      'design by contract',
      'system invariant',
    ],
    domain: 'discrete-math',
    summary:
      'Induction proves a property for all n from a base case and a step from n to n+1. The same argument shows that every operation of a component, such as a ledger posting, preserves its invariants, which preconditions, postconditions, constraints and property-based tests make checkable.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'financial', subtopic: 'ledger-integrity' },
      { module: 'testing', subtopic: 'strategy-design' },
    ],
    objectives: [
      {
        id: 'inv-induction',
        level: 2,
        text: 'Identify a complete proof by induction, with a base case and a step that uses the hypothesis, and recognise invalid arguments: checking examples, a step without a base case, or a circular step.',
        relevance: 'expected',
      },
      {
        id: 'inv-contract',
        level: 3,
        text: 'State the invariants, preconditions and postconditions of a component such as a ledger posting or an allocation function, and turn them into constraints, assertions or property-based tests.',
        relevance: 'advanced',
      },
    ],
    related: ['financial-invariants', 'property-based-testing', 'recurrence-relations', 'loop-invariants'],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-modeling-010',
        objective: 'inv-induction',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'financial-ledger-004',
        objective: 'inv-contract',
        dimensions: ['mechanism', 'communication'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-008',
        objective: 'inv-contract',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Mathematical induction: base case, inductive step, strong induction',
        url: 'https://en.wikipedia.org/wiki/Mathematical_induction',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: '5d965d27acc9c7b0',
      limitations:
        "Checked: the induction identity 1+2+...+2^(k-1)=2^k-1 and the base-case-less 'proof' of a false variant by reasoning; the identity and a chunk postcondition run in Python 3.11. Not verified: Wikipedia's induction page was not fetched; inv-contract rests on two open-ended items; loop invariants themselves belong to loop-invariants.",
    },
  },
  {
    id: 'recurrence-relations',
    title: 'Recurrence relations for recursive algorithms',
    aliases: ['recurrence', 'master theorem', 'divide and conquer', 'unrolling a recurrence', 'T(n)', 'recursion tree'],
    domain: 'discrete-math',
    summary:
      'A recurrence expresses the cost of a recursive function through its cost on smaller inputs, such as T(n) = 2T(n/2) + n for merge sort. Unrolling the recursion or applying the master theorem turns it into a closed form such as n log n, n, or 2^n.',
    modules: [{ module: 'algorithms', subtopic: 'complexity-analysis' }],
    objectives: [
      {
        id: 'rec-write',
        level: 2,
        text: 'Write the recurrence of a recursive function from its code: the number of recursive calls, the size of each, and the non-recursive work per call.',
        relevance: 'expected',
      },
      {
        id: 'rec-solve',
        level: 3,
        text: 'Solve T(n) = T(n-1) + c, T(n) = 2T(n-1) + 1, T(n) = T(n/2) + c and T(n) = 2T(n/2) + n by unrolling or the master theorem, summing a geometric series where needed, and say what each means for running time.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['big-o-notation'],
    related: ['loop-invariants-and-induction', 'amortized-complexity'],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-complexity-003',
        objective: 'rec-write',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-012',
        objective: 'rec-solve',
        dimensions: ['application', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Master theorem (analysis of algorithms): T(n) = a T(n/b) + f(n); merge sort and binary search',
        url: 'https://en.wikipedia.org/wiki/Master_theorem_(analysis_of_algorithms)',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: '1148f35ba44cb2d7',
      limitations:
        'Checked: closed forms of T(n-1)+1, 2T(n-1)+1, T(n/2)+1 and 2T(n/2)+n evaluated in Python 3.11; call count 2^21-1 matches algorithms-complexity-003. Not verified: the Wikipedia master-theorem page was not fetched and the regularity condition was not checked; only the n log n recurrence is assessed (rec-solve names four).',
    },
  },
])
