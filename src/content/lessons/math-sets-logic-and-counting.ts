import { defineLessons } from '../define'

/**
 * Part 4.1: the discrete-mathematics basics a backend engineer meets every week: sets and
 * bags, Boolean conditions, counting identifier spaces and the probability behind collisions
 * and failure rates. Every practice step reuses an existing, mapped item.
 */
export default defineLessons([
  {
    id: 'math-sets-logic-and-counting',
    title: 'Sets, Boolean logic, counting and probability for backend work',
    objectives: [
      { concept: 'set-operations', objective: 'sets-apply' },
      { concept: 'set-operations', objective: 'sets-bags' },
      { concept: 'boolean-logic', objective: 'logic-evaluate' },
      { concept: 'boolean-logic', objective: 'logic-sql-null' },
      { concept: 'counting-and-collisions', objective: 'count-product-rule' },
      { concept: 'counting-and-collisions', objective: 'count-birthday-bound' },
      { concept: 'probability-basics', objective: 'prob-independence' },
      { concept: 'probability-basics', objective: 'prob-expectation' },
      { concept: 'probability-basics', objective: 'prob-approximate' },
    ],
    level: 2,
    prerequisites: [],
    minutes: 60,
    segments: [
      {
        id: 'sets-explained',
        type: 'explanation',
        title: 'Sets, and the bags that SQL really uses',
        depths: {
          refresher: [
            '- A **set** is an unordered collection without duplicates. **Union** (A ∪ B) keeps elements in either, **intersection** (A ∩ B) keeps elements in both, **difference** (A − B) keeps elements of A that are not in B.',
            '- SQL maps them to `UNION`, `INTERSECT` and `EXCEPT`. These three remove duplicates.',
            '- A SQL table or query result is a **bag** (multiset): rows can repeat. `UNION ALL` keeps every row, and a join can multiply rows.',
            '- A set of *n* elements has 2^*n* subsets (its **power set**): every element is in or out, so the product rule applies.',
          ].join('\n'),
          foundational: [
            'A **set** is a collection in which each element appears at most once and order does not matter. Take A = {10, 20, 30, 40} and B = {30, 40, 50}:',
            '',
            '- **Union** A ∪ B = {10, 20, 30, 40, 50}: everything in either set.',
            '- **Intersection** A ∩ B = {30, 40}: what both contain.',
            '- **Difference** A − B = {10, 20}, and B − A = {50}. Difference is not symmetric.',
            '- **Symmetric difference** = {10, 20, 50}: elements in exactly one set. It is what a reconciliation between two systems looks for.',
            '- The **complement** of A is only defined relative to a universe U: U − A.',
            '',
            'In SQL, a table is not a set. It is a **bag**: if no key forbids it, the same row can appear many times. Take `a` with values 1, 2, 2, 3 and `b` with values 2, 3, 3, 4:',
            '',
            '- `SELECT x FROM a UNION SELECT x FROM b` returns 1, 2, 3, 4 (4 rows): duplicates are removed.',
            '- `UNION ALL` returns all 8 rows and removes nothing. It is cheaper, because no deduplication is needed.',
            '- `INTERSECT` returns 2 and 3, and `EXCEPT` (a minus b) returns 1.',
            '- `a JOIN b ON a.x = b.x` returns 4 rows: the value 2 appears twice in `a` and once in `b` (2 rows), and 3 appears once in `a` and twice in `b` (2 rows). A join multiplies the counts of matching values.',
            '',
            'Counting subsets uses the product rule you will meet below: each of *n* elements is either in or out, so a set has 2^*n* subsets. Ten feature flags give 1,024 combinations, which is why testing every combination does not scale.',
            '',
            '**Common misconceptions.** Believing that `UNION` and `UNION ALL` differ only in speed (they differ in results whenever duplicates exist); believing that a join on a non-unique column returns at most as many rows as the larger table (it can return more); treating a SQL table as a set when no unique constraint exists.',
          ].join('\n'),
          production: [
            '- Use `UNION ALL` when the branches cannot overlap or duplicates are wanted. A `UNION` sorts or hashes the whole result to deduplicate it.',
            '- A report that “doubled” after a join almost always joined on a non-unique column. Check the cardinality of the join key.',
            '- Reconciling two systems is a symmetric difference of their key sets: keys only in A, keys only in B, then compare the values of the intersection.',
            '- In application code, `HashSet` and `Set` give set semantics, but equality comes from `equals` and `hashCode`, not from your intuition about “the same thing”.',
          ].join('\n'),
        },
        simplifications: [
          'Only finite sets are discussed. Set-theoretic paradoxes and infinite sets are left out.',
          'SQL set operators are described in their default (distinct) form; INTERSECT ALL and EXCEPT ALL exist in PostgreSQL.',
        ],
      },
      {
        id: 'logic-explained',
        type: 'explanation',
        title: 'Boolean conditions, De Morgan and three-valued logic',
        depths: {
          refresher: [
            '- **AND**, **OR**, **NOT** combine true/false values. **De Morgan**: NOT (p AND q) = (NOT p) OR (NOT q), and NOT (p OR q) = (NOT p) AND (NOT q). Negating a compound condition flips AND to OR and negates each part.',
            '- Negating a comparison flips it: NOT (x > 5) is x <= 5, not x < 5.',
            '- Programming languages **short-circuit**: `a && b` does not evaluate `b` when `a` is false.',
            '- SQL has a third value, **unknown**, produced by any comparison with NULL. `WHERE` keeps a row only when the condition is **true**, so unknown rows are dropped, and `x NOT IN (…, NULL)` is never true.',
          ].join('\n'),
          foundational: [
            'A **proposition** is a statement that is true or false. The connectives combine them, and a **truth table** lists the result for each combination of inputs. Two expressions are **equivalent** when their truth tables are identical.',
            '',
            '**De Morgan’s laws** say how negation passes through AND and OR:',
            '',
            '- NOT (p AND q) is equivalent to (NOT p) OR (NOT q)',
            '- NOT (p OR q) is equivalent to (NOT p) AND (NOT q)',
            '',
            'In words: “not both” means “at least one is missing”, and “neither” means “both are missing”. The law is exact in the sense that it holds for all four input combinations; a truth table proves it (see the diagram below).',
            '',
            'Other useful equivalences: double negation (NOT NOT p = p), absorption (p OR (p AND q) = p), and the fact that (p AND q) OR (p AND NOT q) = p. Simplifying a condition with them removes dead branches. **XOR** (exactly one true) is (p OR q) AND NOT (p AND q).',
            '',
            'When you negate a comparison, flip the operator, not just the sign: the negation of `seats > 5` is `seats <= 5`. The boundary value 5 belongs to the negation.',
            '',
            'Every Boolean function can be written as an OR of ANDs (**disjunctive normal form**) or an AND of ORs (**conjunctive normal form**). Query planners and rule engines normalise conditions this way.',
            '',
            '**Three-valued logic in SQL.** A comparison with NULL, such as `x = NULL` or `x <> 5` when x is NULL, is neither true nor false but **unknown**. The rules: `unknown AND false` is false, `unknown AND true` is unknown, `unknown OR true` is true, `unknown OR false` is unknown, and `NOT unknown` is unknown. `WHERE` keeps only rows whose condition is true, so unknown rows are dropped. Hence:',
            '',
            '- `x NOT IN (2, NULL)` is never true: for x = 1 it is `1 <> 2 AND 1 <> NULL`, which is true AND unknown = unknown. A single NULL in the list makes `NOT IN` return no rows.',
            '- `NOT (p)` does not return “the rows that were not returned by p”. Rows where p is unknown are in neither result.',
            '',
            '**Common misconceptions.** Negating `a AND b` as `NOT a AND NOT b` (the connective must flip); believing `NOT (x > 5)` equals `x < 5`; believing a NULL comparison is false, so that `NOT` of it would be true.',
          ].join('\n'),
          production: [
            '- When rewriting a `WHERE` clause, derive the new form with De Morgan and test it on rows that contain NULLs and boundary values.',
            '- Prefer `NOT EXISTS` over `NOT IN` against a nullable subquery column, or make the column `NOT NULL`.',
            '- Use `IS NULL` and `IS NOT NULL` (and `IS DISTINCT FROM`) to test for NULL. Never `= NULL`.',
            '- Feature-flag and authorisation rules written as long chains of AND/OR benefit from a truth table: list the combinations that must be allowed.',
          ].join('\n'),
        },
        simplifications: [
          'Quantifiers (for all, there exists) are not covered here; see the deferred topic on predicates.',
          'Short-circuit evaluation is described for languages like Java and Python, not for SQL, whose evaluation order is not specified.',
        ],
      },
      {
        id: 'de-morgan-table',
        type: 'diagram',
        title: 'Truth table: De Morgan for AND',
        purpose:
          'Notice that the two right-hand columns are identical in every row: NOT (p AND q) and (NOT p) OR (NOT q) are the same function. The column for the wrong rewrite, (NOT p) AND (NOT q), differs in the rows where only one input is true.',
        exhibit: {
          id: 'de-morgan',
          kind: 'table',
          title: 'NOT (p AND q) against two rewrites',
          columns: ['p', 'q', 'NOT (p AND q)', '(NOT p) OR (NOT q)', '(NOT p) AND (NOT q)'],
          rows: [
            ['true', 'true', 'false', 'false', 'false'],
            ['true', 'false', 'true', 'true', 'false'],
            ['false', 'true', 'true', 'true', 'false'],
            ['false', 'false', 'true', 'true', 'true'],
          ],
          caption: 'Equivalent expressions have identical columns.',
        },
        alt: 'A truth table with four rows for the combinations of p and q. The column for NOT (p AND q) reads false, true, true, true. The column for (NOT p) OR (NOT q) reads the same: false, true, true, true. The column for (NOT p) AND (NOT q) reads false, false, false, true, so it is not equivalent.',
      },
      {
        id: 'worked-negation-null',
        type: 'worked-example',
        title: 'Worked example: negating a condition when NULL is present',
        problem:
          "A query selects accounts with `status = 'ACTIVE' AND (region = 'EU' OR tier >= 3)`. A teammate needs the “other” accounts and writes the rewrite below. Derive the correct negation, and say which rows neither query returns.\n\nRows (id, status, region, tier): (1, ACTIVE, EU, 1), (2, ACTIVE, US, 5), (3, ACTIVE, US, 1), (4, CLOSED, EU, 5), (5, ACTIVE, NULL, 2), (6, ACTIVE, NULL, 4), (7, NULL, EU, 1), (8, ACTIVE, EU, NULL).",
        assumptions: [
          'SQLite 3.39 was used to compute the result sets; PostgreSQL follows the same three-valued rules.',
          'Only the status, region and tier columns matter; id is the row label.',
        ],
        steps: [
          {
            text: "Write the condition as p AND (q OR r) with p = (status = 'ACTIVE'), q = (region = 'EU'), r = (tier >= 3).",
            why: 'Naming the parts shows the structure that De Morgan acts on.',
          },
          {
            text: 'Apply De Morgan to the outer AND: NOT (p AND (q OR r)) = (NOT p) OR NOT (q OR r). Apply it again inside: NOT (q OR r) = (NOT q) AND (NOT r).',
            why: 'Each negation flips the connective and negates the parts. Doing it in two steps avoids dropping a parenthesis.',
          },
          {
            text: "Negate each comparison by flipping the operator: NOT p is `status <> 'ACTIVE'`, NOT q is `region <> 'EU'`, NOT r is `tier < 3`. The result is `status <> 'ACTIVE' OR (region <> 'EU' AND tier < 3)`.",
            why: 'The boundary 3 belongs to the original condition (>=), so the negation must use <, not <=.',
            learnerCompletes: true,
          },
          {
            text: 'Evaluate both queries on the eight rows. `NOT (...)` and the rewrite both return ids 3 and 4. The original condition returns ids 1, 2, 6 and 8.',
            why: 'The rewrite agrees with the NOT form on every row, including the rows with NULL, which confirms the derivation.',
            state: 'original: 1, 2, 6, 8 · negation: 3, 4 · neither: 5, 7',
          },
          {
            text: 'Look at the rows in neither result: id 5 (region NULL, tier 2) and id 7 (status NULL). For them the original condition is unknown, so NOT of it is unknown too.',
            why: 'This is the difference between SQL’s logic and two-valued logic: the negation is not the complement of the original result.',
          },
        ],
        result:
          "The correct rewrite is `status <> 'ACTIVE' OR (region <> 'EU' AND tier < 3)`. It returns ids 3 and 4, the original returns 1, 2, 6 and 8, and ids 5 and 7 are returned by neither because their condition is unknown.",
        incorrectApproach: {
          approach:
            "Rewriting the negation as `status <> 'ACTIVE' AND (region <> 'EU' OR tier < 3)`, keeping the connectives and only negating the comparisons, and then expecting the two queries together to return every row.",
          whyItFails:
            'De Morgan flips AND to OR and OR to AND. The wrong form returns no rows at all on this data (the only non-ACTIVE row with a known status, id 4, has region EU and tier 5, so the inner OR is false), and even the correct negation does not return the rows where the condition is unknown.',
        },
        next: { kind: 'question', id: 'databases-sql-012' },
      },
      {
        id: 'counting-probability-explained',
        type: 'explanation',
        title: 'Counting identifier spaces and probability',
        depths: {
          refresher: [
            '- **Product rule**: independent choices multiply. A code of *n* positions over an alphabet of *k* symbols has *k*^*n* values: 62^5 = 916,132,832 for five case-sensitive alphanumeric characters.',
            '- For **independent** events the probabilities multiply: P(A and B) = P(A) P(B). The chance that at least one of *n* attempts fails is 1 − (1 − p)^*n*, the complement of “all succeed”.',
            '- **Expected value** is the probability-weighted average. Attempts until the first success of probability *p* average 1/*p*, and expectations add (linearity), even when the parts are dependent.',
            '- **Birthday bound**: *n* random draws from *N* values collide with probability about *n*²/(2*N*) while that is small. A 50% chance of a collision arrives near √*N* draws, far below *N*.',
          ].join('\n'),
          foundational: [
            '**Counting by the product rule.** If a result is built by independent choices, the number of results is the product of the number of options at each step. A licence plate with three letters then four digits has 26^3 × 10^4 = 175,760,000 values. A hexadecimal id of 8 digits has 16^8 = 2^32 values, since each digit is 4 bits. A set of *n* flags has 2^*n* combinations. Adding one position multiplies the space by the alphabet size.',
            '',
            'Python’s `math.perm(n, k)` counts arrangements of *k* of *n* distinct items in order (*n*!/(*n*−*k*)!), and `math.comb(n, k)` counts selections without order. For instance `math.comb(5, 2)` is 10 and `math.perm(5, 2)` is 20.',
            '',
            '**Probability.** Each outcome gets a number between 0 and 1. Two events are **independent** when knowing one tells nothing about the other, and then P(A and B) = P(A) P(B). “At least one” is the opposite of “none”, so P(at least one failure in *n* tries) = 1 − P(no failure) = 1 − (1 − *p*)^*n*. For 10 independent calls of 99.5% success each, the chance that all succeed is 0.995^10 = 0.951, so about 4.9% of page loads see a failure. When *n* *p* is small, the first-order estimate *n* *p* is close. Independence is an assumption: calls that share a database or a deployment fail together, and then the product formula is too optimistic. For *n* independent replicas that each fail with probability *p*, all of them fail with probability *p*^*n*, which is why redundancy helps only as far as failures are independent.',
            '',
            '**Expected value** is the sum of each outcome times its probability. If an attempt succeeds with probability *p* and attempts are independent, the number of attempts until the first success averages 1/*p*: four attempts when *p* = 0.25. A mean is not a promise: with *p* = 0.25, the chance of still failing after 4 attempts is 0.75^4 = 32%. **Linearity of expectation** says E[X + Y] = E[X] + E[Y] always, so the expected cost of a job is the sum of the expected costs of its steps.',
            '',
            '**The birthday bound.** Draw *n* values uniformly from *N* possibilities. There are *n*(*n*−1)/2 pairs, and each pair matches with probability 1/*N*, so the chance that some pair matches is at most *n*(*n*−1)/(2*N*) (the union bound, which needs no independence), and for small results it is close to that: about *n*²/(2*N*). The exact value is 1 minus the chance that all draws differ. The approximation is good while the result is small and breaks down as it approaches 1: for *N* = 2^32 and *n* = 10,000 the approximation is 0.01164 and the exact value is 0.01157, but for *n* = 100,000 the approximation exceeds 1 while the exact value is 0.688. The collision probability reaches 50% after about 1.18 √*N* draws: 77,163 draws for 2^32 values.',
            '',
            'Sizing an identifier: to keep the collision probability below *p* among *n* identifiers, you need *N* ≥ *n*²/(2*p*). For 10^9 identifiers and *p* = 10^−9 that is *N* ≥ 5 × 10^26, which is at least 89 bits. A version 4 UUID has 122 random bits (RFC 9562), which gives about 9 × 10^−20 for 10^9 identifiers if the random source is good. A 6-character base-62 code has only 35.7 bits, so random codes of that length need a uniqueness check.',
            '',
            '**Trading error for memory.** A **Bloom filter** answers “possibly present” or “definitely absent”: it can produce false positives but never false negatives, and about 9.6 bits per element give a 1% false-positive probability, whatever the size of the elements. The error rate is a long-run probability, not a guarantee for each answer, so a design must say what happens on a false positive.',
            '',
            '**Common misconceptions.** Adding where the product rule applies (62 × 7 instead of 62^7); believing a huge space makes random collisions negligible without computing *n*²/(2*N*); applying the independence product to correlated failures; reading an expected value as a guaranteed bound.',
          ].join('\n'),
          production: [
            '- Size random identifiers with the birthday bound, not with the space size alone. If they must be short, enforce uniqueness with a constraint and retry on conflict.',
            '- Treat availability numbers multiplicatively: a request that needs 10 dependencies at 99.5% each is a 95% request. Fan-out depth is a budget.',
            '- Retries multiply load by the expected number of attempts, 1/*p*. Put a cap and a backoff on them.',
            '- When using a Bloom filter, write down the false-positive rate you accept and the authoritative check behind it.',
          ].join('\n'),
        },
        simplifications: [
          'The birthday bound assumes uniform, independent draws; identifiers from a weak or time-biased generator collide more often.',
          'Only the union bound and first-order approximations are used; the exact formulas appear in the readings of the counting concept.',
        ],
      },
      {
        id: 'birthday-table',
        type: 'diagram',
        title: 'When the birthday approximation holds',
        purpose:
          'Notice how close the approximation is while the probability is small (the first rows) and that it overshoots as the probability grows: at 100,000 draws it exceeds 1, which is impossible for a probability.',
        exhibit: {
          id: 'birthday-32-bits',
          kind: 'table',
          title: 'Collision probability for n random 32-bit values (N = 4,294,967,296)',
          columns: ['n draws', 'n²/(2N)', 'Exact probability'],
          rows: [
            ['1,000', '0.000116', '0.000116'],
            ['10,000', '0.01164', '0.01157'],
            ['77,163', '0.693', '0.500'],
            ['100,000', '1.164', '0.688'],
          ],
          caption: 'Computed with Python 3.11; the exact value is 1 − ∏(1 − i/N).',
        },
        alt: 'A table of collision probabilities for random 32-bit values. For 1,000 draws both the approximation and the exact value are about 0.000116. For 10,000 draws they are 0.01164 and 0.01157. For 77,163 draws the approximation says 0.693 while the exact probability is 0.500. For 100,000 draws the approximation gives 1.164, which is above 1, while the exact probability is 0.688.',
      },
      {
        id: 'worked-id-size',
        type: 'worked-example',
        title: 'Worked example: how long must a random identifier be?',
        problem:
          'A service will generate 10^9 random identifiers over its lifetime and wants the probability of any collision to be below 10^-9. How many random bits are needed, and is a 6-character base-62 code enough?',
        assumptions: [
          'Identifiers are drawn uniformly and independently.',
          'The union bound n(n-1)/(2N) is used as the (slightly pessimistic) estimate.',
        ],
        steps: [
          {
            text: 'Write the requirement: n²/(2N) ≤ p, with n = 10^9 and p = 10^-9.',
            why: 'The birthday bound turns “no collision” into an inequality on N that can be solved.',
          },
          {
            text: 'Solve for N: N ≥ n²/(2p) = 10^18 / (2 × 10^-9) = 5 × 10^26.',
            why: 'N is the size of the identifier space, the quantity the designer controls.',
          },
          {
            text: 'Convert to bits: log2(5 × 10^26) ≈ 88.7, so at least 89 bits.',
            why: 'Identifier length is chosen in bits or characters, not as a count of values.',
            learnerCompletes: true,
          },
          {
            text: 'Compare with a 6-character base-62 code: 62^6 ≈ 5.7 × 10^10, which is about 35.7 bits, and with a version 4 UUID, which has 122 random bits.',
            why: 'The comparison shows which choices clear the bar: 35.7 bits is far short, 122 bits leaves about 9 × 10^-20 at 10^9 identifiers.',
            state: 'needed ≥ 89 bits · base-62 (6 chars) = 35.7 bits · UUID v4 = 122 bits',
          },
        ],
        result:
          'At least 89 random bits are needed. A 6-character base-62 code has only about 35.7 bits, so it needs a uniqueness constraint and a retry. A 122-bit UUID is comfortably large enough, provided the random source is good.',
        incorrectApproach: {
          approach:
            'Reasoning that a space of 5.7 × 10^10 codes is “much larger than” 10^9 identifiers, so collisions are negligible.',
          whyItFails:
            'The collision chance depends on n²/(2N), not on n/N. With n = 10^9 and N = 5.7 × 10^10 the estimate is about 8.8 million, far above 1, so a collision is almost certain; the chance of a collision reaches 50% after about 1.18 √N, around 280,000 draws.',
        },
        next: { kind: 'question', id: 'sysdesign-estimation-010' },
      },
      {
        id: 'recall-bags',
        type: 'recall',
        title: 'Recall: row counts of union, union all and join',
        item: { kind: 'question', id: 'databases-sql-011' },
      },
      {
        id: 'apply-sets',
        type: 'application',
        title: 'Application: set operators on two small tables',
        item: { kind: 'question', id: 'databases-sql-010' },
      },
      {
        id: 'apply-logic',
        type: 'application',
        title: 'Application: negating a compound condition',
        item: { kind: 'question', id: 'databases-sql-012' },
      },
      {
        id: 'apply-null',
        type: 'application',
        title: 'Application: a NOT IN that returns nothing',
        item: { kind: 'question', id: 'databases-sql-002' },
      },
      {
        id: 'apply-product-rule',
        type: 'application',
        title: 'Application: the size of a short-code space',
        item: { kind: 'question', id: 'sysdesign-estimation-009' },
      },
      {
        id: 'apply-expectation',
        type: 'application',
        title: 'Application: expected time of a retried job',
        item: { kind: 'question', id: 'sysdesign-estimation-013' },
      },
      {
        id: 'apply-birthday',
        type: 'application',
        title: 'Application: collisions among random short codes',
        item: { kind: 'question', id: 'sysdesign-estimation-010' },
      },
      {
        id: 'apply-fan-out',
        type: 'application',
        title: 'Application: availability of a page that calls many services',
        item: { kind: 'question', id: 'sysdesign-estimation-011' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'SQL tables and results are bags: `UNION` removes duplicates, `UNION ALL` keeps them, a join on a non-unique key multiplies rows.',
          'De Morgan: negating AND gives OR of the negations, and the other way round. Negate a comparison by flipping the operator.',
          'A NULL comparison is unknown; `WHERE` keeps only true, so a NULL in a `NOT IN` list returns nothing, and `NOT (p)` is not the complement of p.',
          'Independent choices multiply: k^n codes. Independent probabilities multiply: at least one failure among n tries is 1 − (1 − p)^n.',
          'Expected attempts until success is 1/p; a mean is not a bound.',
          'Random identifiers collide with probability about n²/(2N) while small, so size N from n²/(2p), not from n.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-bags',
        'apply-sets',
        'apply-logic',
        'apply-null',
        'apply-product-rule',
        'apply-expectation',
        'apply-birthday',
        'apply-fan-out',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation'],
      fingerprint: '021d9eeeea89b0c3',
      limitations:
        'Arithmetic (product rule, birthday table, ID sizing, fan-out, expectation, Bloom rate by simulation) run in Python 3.11; set and NOT/NULL examples run in SQLite 3.39; RFC 9562 s5.4 fetched. Not verified: PostgreSQL pages not re-fetched; Wikipedia readings for independence, expectation and Bloom not fetched; no checkpoint assesses prob-approximate.',
    },
  },
])
