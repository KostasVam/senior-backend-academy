import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-cryptographic-hashing',
    title: 'Cryptographic hash functions: what each property protects',
    objectives: [{ concept: 'hashing-and-macs', objective: 'hm-properties' }],
    level: 2,
    prerequisites: ['hash-function'],
    minutes: 15,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['hash-function'],
      },
      {
        id: 'three-properties',
        type: 'explanation',
        title: 'Three properties, three different attackers',
        depths: {
          refresher: [
            '- **Preimage resistance** (one-way): given a hash value, finding an input that produces it is infeasible.',
            '- **Second preimage resistance**: given an input, finding a different input with the same hash is infeasible.',
            '- **Collision resistance**: finding any two different inputs with the same hash is infeasible.',
            '- For an L-bit hash, the expected strengths are L bits for the first two and L/2 bits for collisions.',
          ].join('\n'),
          foundational: [
            'A hash table needs a hash that spreads typical keys evenly. Security needs more: the hash must hold up against someone **searching** for inputs on purpose. NIST describes three expected properties of a cryptographic hash function, and they differ in what the attacker starts with.',
            '',
            '- **Preimage resistance.** The attacker has only a hash value and wants any input that produces it. This is the "one-way" property.',
            '- **Second preimage resistance.** The attacker has a specific input, for example a released file, and wants a different input with the same hash.',
            '- **Collision resistance.** The attacker is free to choose both inputs and only needs them to share a hash.',
            '',
            'The last one is the easiest for the attacker, so it is the weakest property. NIST SP 800-107 gives the expected strength of an L-bit hash as L bits against preimages and second preimages but only L/2 bits against collisions, because of the birthday bound: SHA-256 offers about 128 bits of collision resistance.',
            '',
            '**Why it matters.** A digital signature signs the hash of a document, not the document. If the signer will sign documents the attacker prepared, two prepared documents with the same hash yield one signature that verifies for both. Signatures and certificates therefore need collision resistance; a published checksum for a file you released needs second preimage resistance.',
            '',
            '**Common misconceptions.**',
            '',
            '- "A 256-bit hash gives 256 bits of security." Against collisions it gives about 128.',
            '- "A hash with a good spread is fine for integrity." Hash table hashes are designed for speed and spread, not against search. In Java, `"Aa".hashCode()` and `"BB".hashCode()` are both 2112, and so are any strings built from those blocks, so colliding inputs can be produced at will.',
            '- "Truncating a hash keeps its strength." Truncating to t bits reduces collision resistance to t/2 bits.',
            '- "Hashing a secret hides it." A hash of a low-entropy value, such as a password or a phone number, can be found by trying candidates. That is what slow, salted password hashing is for.',
          ].join('\n'),
          production: [
            'Use an approved hash such as SHA-256 or stronger wherever an attacker might choose inputs: signatures, certificates, content addressing that is trusted, and integrity checks of data from outside. MD5 and SHA-1 are broken for collisions; a serious attack on the collision resistance of SHA-1 was announced in 2005, and NIST plans to complete its transition away from SHA-1 by 31 December 2030.',
            '',
            'Keep fast non-cryptographic hashes (`hashCode`, CRC32, MurmurHash) for hash tables, partitioning and detecting accidental corruption. When integrity must hold against someone who can change both the data and the checksum, a plain hash is not enough at all: use a MAC with a secret key or a signature.',
          ].join('\n'),
        },
        simplifications: [
          'The strengths quoted are the expected ones for an ideal hash; NIST notes that SHA-1 falls short of its expected collision strength.',
        ],
      },
      {
        id: 'properties-table',
        type: 'diagram',
        title: 'What the attacker is given, and what each use needs',
        purpose:
          'Notice that the attacker has the most freedom against collision resistance, which is why it is the weakest property and why uses that let the attacker shape the input need it.',
        exhibit: {
          id: 'hash-properties',
          kind: 'table',
          title: 'The three properties of a cryptographic hash function (L-bit output)',
          columns: [
            'Property',
            'The attacker is given',
            'The attacker must find',
            'Expected strength',
            'A use that relies on it',
          ],
          rows: [
            [
              'Preimage resistance',
              'A hash value',
              'Any input with that hash',
              'L bits',
              'Storing a hash of a high-entropy token instead of the token',
            ],
            [
              'Second preimage resistance',
              'One input',
              'A different input with the same hash',
              'L bits',
              'A published checksum for a file you released',
            ],
            [
              'Collision resistance',
              'Nothing: they choose both inputs',
              'Any two inputs with the same hash',
              'L/2 bits',
              'Signing documents someone else prepared',
            ],
          ],
          caption: 'Strengths as given in NIST SP 800-107 Rev. 1, sections 3 and 4.2.',
        },
        alt: 'A table of three rows. Preimage resistance: the attacker is given a hash value and must find any input with that hash; expected strength L bits; relied on when storing a hash of a high-entropy token instead of the token. Second preimage resistance: the attacker is given one input and must find a different input with the same hash; L bits; relied on by a published checksum for a file you released. Collision resistance: the attacker is given nothing and chooses both inputs, needing any two with the same hash; L/2 bits; relied on when signing documents someone else prepared.',
      },
      {
        id: 'choose-a-hash',
        type: 'worked-example',
        title: 'Choosing the hash for three jobs',
        problem:
          'A service (1) groups cache keys into 64 in-memory buckets, (2) publishes a checksum next to each release file it builds, and (3) signs invoices that partners upload. For each job, which property matters and which kind of hash fits?',
        assumptions: [
          'The release checksums are published over HTTPS on the same site as the files.',
          'Partners can upload any invoice content they like.',
        ],
        steps: [
          {
            text: 'Bucketing cache keys: only an even spread over typical keys matters, so a fast non-cryptographic hash such as `hashCode` is fine.',
            why: 'Nobody gains anything by making two cache keys collide beyond a slightly fuller bucket, so paying for a cryptographic hash buys nothing.',
          },
          {
            text: 'Release checksums: an attacker who replaces a file must match the published hash of a file you built, so the property is second preimage resistance. Use SHA-256.',
            why: 'The attacker does not choose the original file; they must match a given one.',
          },
          {
            text: 'Signing partner invoices: the partner prepares the input, so they could prepare two invoices with one hash. The property is collision resistance, which still points to SHA-256 or stronger, never MD5 or SHA-1.',
            why: 'Collision resistance is the weakest property, and it is the one the attacker gets to attack here.',
          },
        ],
        result:
          'Non-cryptographic hashing for the buckets, SHA-256 for checksums (second preimage resistance) and for signatures (collision resistance), with the understanding that a checksum served from the same place as the file only detects accidental corruption; a signature is needed if the site itself could be compromised.',
        incorrectApproach: {
          approach:
            'Use CRC32 for all three, because it is fast and "collisions are rare": a 32-bit value has four billion possibilities.',
          whyItFails:
            'Rarity applies to random inputs, not to an attacker. CRC32 was designed to catch accidental errors and has no resistance against a deliberate search, and even an ideal 32-bit hash would give only about 16 bits of collision resistance, so matching or colliding values can be produced quickly. It is fine for the buckets and for catching transmission errors, never for the checksum against tampering or the signatures.',
        },
      },
      {
        id: 'recall-primitives',
        type: 'recall',
        title: 'Quick check: which tool for which job',
        item: { kind: 'question', id: 'security-crypto-011' },
      },
      {
        id: 'apply-signing',
        type: 'application',
        title: 'Apply it: the property a signing service needs',
        item: { kind: 'question', id: 'security-crypto-013' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Preimage: given a hash, find an input. Second preimage: given an input, find another. Collision: find any two.',
          'For an L-bit hash, collisions cost about 2^(L/2) work, so SHA-256 gives about 128 bits of collision resistance.',
          'Signatures need collision resistance when the attacker can shape what is signed; MD5 and SHA-1 are out.',
          'Hash table hashes are for spread and speed; collisions in them can be made at will.',
          'A plain hash does not stop someone who can change both the data and its hash: that needs a MAC or a signature.',
        ],
      },
    ],
    completion: { attempt: ['recall-primitives', 'apply-signing'] },
    resources: [{ kind: 'primer', id: 'security/cryptography-secrets' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'ed6283ab4ae3b6b2',
      limitations:
        'Property definitions, L and L/2, truncation, signature need and SHA-1 dates read in NIST SP 800-107r1 and the 2022 NIST notice; Java "Aa"/"BB" hashCode run. Not verified: MD5 broken for collisions; CRC32 claims softened to no-search-resistance, linearity not cited.',
    },
  },
])
