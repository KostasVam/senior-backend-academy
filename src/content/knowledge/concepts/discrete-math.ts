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
        text: "Evaluate and simplify conditions with AND, OR and NOT, and negate a compound condition correctly with De Morgan's laws.",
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
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        "Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: De Morgan's laws and WHERE keeping only true rows against the cited pages.",
      fingerprint: '7f648211d3fe3364',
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
        title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
        kind: 'book',
        locator: 'Section 5.4.1, The birthday paradox (3rd edition)',
      },
      {
        title: 'Discrete Mathematics and Its Applications (Rosen)',
        kind: 'book',
        locator: 'Section 6.1, The Basics of Counting (7th edition)',
      },
    ],
    review: {
      status: 'draft',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Reviewed by a second model, which qualified the birthday approximation; the replacement book locators were not checked against the text. Stays draft.',
    },
  },
])
