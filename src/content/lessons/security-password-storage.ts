import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-password-storage',
    title: 'Storing passwords: salts, work factors and rehashing at login',
    objectives: [
      { concept: 'password-storage', objective: 'ps-salt-cost' },
      { concept: 'password-storage', objective: 'ps-params' },
    ],
    level: 2,
    prerequisites: ['hashing-and-macs'],
    minutes: 25,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['hashing-and-macs'],
      },
      {
        id: 'why-slow',
        type: 'explanation',
        title: 'Why a fast hash is the wrong tool for passwords',
        depths: {
          refresher: [
            '- Store passwords with a **password hashing function**: Argon2id first, scrypt if Argon2id is not available, bcrypt for legacy systems, PBKDF2 where FIPS-140 compliance is required.',
            '- Do not store a fast hash such as SHA-256, salted or not: an attacker with the table can test guesses very quickly.',
            '- A **unique random salt per password** stops precomputed tables and stops one guess from being tested against every user at once. It is not secret.',
            '- The **work factor** makes each guess expensive. Argon2id and scrypt are also **memory-hard**, which limits how many guesses run in parallel on GPUs.',
            '- Store the algorithm and parameters with each hash so that they can be raised later.',
          ].join('\n'),
          foundational: [
            'After a breach, the attacker does not invert password hashes. They take a list of likely passwords, hash each candidate the way your system does, and compare. How many candidates they can test per second is set by how expensive your function is.',
            '',
            '**Fast hashes.** SHA-256 is a good cryptographic hash, and that is the problem: it is designed to be fast. The OWASP Password Storage Cheat Sheet states that fast algorithms such as SHA-256 are not suitable for password storage because they let attackers make large numbers of guesses quickly. Human-chosen passwords come from a small space, so a fast hash does not protect them.',
            '',
            '**Salt: uniqueness.** A salt is a random value generated for each password and stored with the hash. Two users with the same password then have different hashes, a precomputed table built for one salt is useless for the others, and the attacker must attack each user separately. A salt does not make a single guess slower, and it is not a secret: the hash string of Argon2id or bcrypt contains it in clear text. RFC 9106 recommends a 16-byte salt for password hashing.',
            '',
            '**Work factor: cost per guess.** A password hashing function takes parameters that make it as slow as you choose. You pay this cost once per login; the attacker pays it once per guess, for every user. Argon2 is described in RFC 9106 as a memory-hard function: each evaluation needs a block of memory, so an attacker cannot simply run thousands of evaluations side by side on a GPU or a custom chip. Argon2id is the variant RFC 9106 requires every implementation to support; it mixes data-independent memory access, which resists side-channel attacks, with data-dependent access, which resists time-memory trade-offs.',
            '',
            '**Common misconceptions.**',
            '',
            '- "A per-user salt makes brute force infeasible." It only stops work from being shared between users.',
            '- "Encrypting passwords is safer, because we can recover them." Anyone who gets the key gets every password. Passwords are hashed so that nobody, including you, can read them.',
            '- "The slow hash replaces rate limiting." It protects against offline guessing after a leak. Online guessing still needs throttling, and the expensive hash makes the login endpoint a tempting target for resource exhaustion.',
          ].join('\n'),
        },
        simplifications: [
          'PBKDF2 and FIPS-140 are mentioned only by name; the lesson does not cover its parameters beyond the OWASP figures in the next section.',
        ],
      },
      {
        id: 'parameters-and-limits',
        type: 'explanation',
        title: 'Minimum parameters, bcrypt\'s 72 bytes, rehashing and pepper',
        depths: {
          foundational: [
            '**Minimum parameters.** OWASP lists equivalent minimum configurations; a larger cost is better as long as the login service can afford it.',
            '',
            '- **Argon2id**: m = 19 MiB, t = 2, p = 1 is one of its listed options; others trade memory for iterations, such as m = 46 MiB, t = 1, or m = 12 MiB, t = 3, all with p = 1. RFC 9106 itself recommends far more where the hardware allows it: 2 GiB with t = 1, or 64 MiB with t = 3, both with 4 lanes.',
            '- **scrypt**: N = 2^17 (128 MiB), r = 8, p = 1, or equivalent options such as N = 2^16 (64 MiB), r = 8, p = 2.',
            '- **bcrypt**: a work factor of at least 10, and as high as the verification servers allow.',
            '- **PBKDF2-HMAC-SHA256**: 600,000 iterations.',
            '',
            '**bcrypt reads only 72 bytes.** In most implementations bcrypt has a maximum input length of 72 bytes; anything after that is ignored, so two long passphrases that share their first 72 bytes are accepted for each other. Count bytes, not characters: in UTF-8 a character can take up to four bytes. OWASP advises enforcing a maximum password length of 72 bytes for passwords hashed with bcrypt. When new hashes use Argon2id, a cap protects nothing new and would lock out users with longer existing passphrases; rehashing at login fixes them instead. Pre-hashing the password to shorten it is possible but has pitfalls: OWASP warns that passing a raw hash output to bcrypt can be dangerous because the output can contain null bytes. Argon2id has no such limit, which is one more reason to prefer it.',
            '',
            '**Raising the cost later: rehash at login.** Hardware gets faster, so the cost must go up over time. You cannot recompute a hash without the password, and the only moment you have it is a successful login. The usual approach, as OWASP describes it, is to wait for the user\'s next login: verify against the stored hash with its stored parameters, then, if those parameters are older or weaker than the current policy, hash the password again with the current ones and replace the stored value. This works only if every stored hash records its algorithm and parameters, which the standard hash strings of Argon2id, scrypt and bcrypt do.',
            '',
            'Users who never log in keep the old hash. If it already meets the minimum, such as bcrypt at cost 10, it can simply wait for the next login. For a weak legacy scheme below the minimum, such as MD5 or SHA-1, OWASP describes two options: expire those passwords and require a reset, or hash the existing hashes with the new algorithm now (a layered hash) and replace each with a direct hash at the next login. OWASP notes that layering avoids needing the password but can make the hashes easier to crack, so it is a bridge, not an end state.',
            '',
            '**Pepper: an optional extra.** A pepper is a secret applied to every password hash in addition to the salt, kept outside the database, for example in a secrets manager or a hardware security module. It helps when the database leaks but the secret store does not. It costs something: OWASP notes that the pepper must be stored separately from the password database and is not public, and that if it is compromised it must be changed, which requires the affected users to set new passwords. A pepper adds to a strong password hash; it never replaces one.',
          ].join('\n'),
          production: [
            'Pick Argon2id with parameters at or above the OWASP minimum, then measure one verification on the production hardware and raise the cost until it uses the latency budget you can afford. Memory per hash multiplied by concurrent logins must fit into the container\'s memory limit, and the login endpoint needs rate limiting because every attempt now costs real CPU and memory. Use a library or framework encoder that writes self-describing hash strings and can report that a hash needs upgrading, so that rehash at login is a few lines of code.',
            '',
            'If you are working through the rest-api project, its tenant-isolation stage is where it stores user passwords; this lesson is the background for that step.',
          ].join('\n'),
        },
        simplifications: [
          'Only the listed minimums are quoted; OWASP gives further equivalent Argon2id and scrypt options.',
          'Pre-hashing for bcrypt and the different ways of applying a pepper are named, not taught.',
        ],
      },
      {
        id: 'upgrade-example',
        type: 'worked-example',
        title: 'Moving a bcrypt login service to Argon2id',
        problem:
          'A fictional service has stored bcrypt hashes with work factor 10 since 2019. The team adopts Argon2id with m = 19 MiB, t = 2, p = 1 for all new and changed passwords. How do existing users move to the new scheme?',
        assumptions: [
          'Each stored hash is a standard bcrypt string, which records its algorithm and work factor.',
          'The service never had the plaintext passwords after hashing them.',
        ],
        steps: [
          {
            text: 'At login, read the algorithm and parameters from the stored hash and verify with them: bcrypt for old hashes, Argon2id for new ones.',
            why: 'The stored string says how it was made, so old and new hashes can live side by side.',
          },
          {
            text: 'If the password verified and the stored hash is not Argon2id with the current parameters, hash the password just supplied with Argon2id and a new salt, and replace the stored value.',
            why: 'A successful login is the only time the plaintext is available, so it is the only time a direct new hash can be made.',
          },
          {
            text: 'Let accounts that do not log in keep their bcrypt hashes, and optionally set a date after which any left are expired and need a reset.',
            why: 'bcrypt at cost 10 already meets the OWASP minimum, so there is no urgency. Expiring or layering at once is for legacy schemes below the minimum, such as MD5 or SHA-1, and OWASP notes that layered hashes can be easier to crack.',
          },
        ],
        result:
          'Hashes are upgraded one by one at login without ever needing the plaintext in bulk, and accounts that stay inactive keep hashes that already meet the minimum until they return or an optional expiry date passes.',
        incorrectApproach: {
          approach: 'Run a batch job that converts every stored bcrypt hash into a direct Argon2id hash of the password overnight.',
          whyItFails:
            'A direct Argon2id hash needs the password, and the service only has bcrypt outputs. A batch job can only wrap the old hash in a new one (a layered hash), which still has to be replaced at the next login.',
        },
      },
      {
        id: 'recall-salt-cost',
        type: 'recall',
        title: 'Quick check: what the salt and the work factor each add',
        item: { kind: 'question', id: 'security-crypto-001' },
      },
      {
        id: 'apply-upgrade',
        type: 'application',
        title: 'Apply it: review a password-storage upgrade',
        item: { kind: 'question', id: 'security-crypto-018' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Fast hashes such as SHA-256 let an attacker test guesses quickly; use Argon2id, scrypt, bcrypt or PBKDF2.',
          'The salt gives uniqueness, the work factor gives cost per guess; neither is secret.',
          'OWASP minimums: Argon2id m = 19 MiB, t = 2, p = 1 (or an equivalent option); scrypt N = 2^17, r = 8, p = 1; bcrypt cost 10; PBKDF2-HMAC-SHA256 600,000 iterations.',
          'Most bcrypt implementations ignore input after 72 bytes: cap passwords that are still hashed with bcrypt, or move to Argon2id and rehash at login.',
          'Raise the cost by rehashing at the next successful login; expire or layer only hashes below the minimum.',
          'A pepper kept outside the database is an optional extra, not a replacement, and changing it forces password resets.',
        ],
      },
    ],
    completion: { attempt: ['recall-salt-cost', 'apply-upgrade'] },
    resources: [
      { kind: 'primer', id: 'security/cryptography-secrets' },
      { kind: 'lesson', id: 'security-cryptographic-hashing' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the OWASP Password Storage Cheat Sheet and RFC 9106 (Argon2); findings applied and re-reviewed. No human expert review.',
      fingerprint: '32d78f4ea2f6e505',
    },
  },
])
