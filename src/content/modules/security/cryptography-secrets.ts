import { code, defineQuestions } from '@/content/define'

export default defineQuestions('security', 'cryptography-secrets', [
  {
    id: 'security-crypto-001',
    tags: ['password-hashing', 'argon2', 'bcrypt', 'salt', 'offline-attack'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Salted SHA-256 versus Argon2id for stored passwords',
    prompt:
      'A legacy system stores `SHA-256(salt + password)` with a random 16-byte salt per user. A security review asks for a migration to Argon2id, or bcrypt where Argon2id is not available. A colleague objects: "The salt already defeats rainbow tables, and SHA-256 is not broken. What would Argon2id add?"\n\nWhich answer names the real difference for an attacker who has stolen the credentials table?',
    options: [
      {
        id: 'cost-per-guess',
        text: 'The cost of each guess. Salted SHA-256 can be tried billions of times per second on GPUs; Argon2id makes every guess cost tunable time and memory.',
        rationale:
          'Correct. The attacker does not invert the hash; they hash candidate passwords and compare. A salt forces that work to be repeated per user but does not make one attempt slower. A password hashing function is slow on purpose and, for Argon2id, memory-hard, which removes most of the advantage of GPUs.',
      },
      {
        id: 'collisions',
        text: 'Collision resistance. Argon2id produces longer digests, so it is far less likely that two different passwords map to the same stored value.',
        rationale:
          'Collisions are not the threat. SHA-256 has no practical collisions, and an attacker gains nothing from one. The weakness is that passwords come from a small, guessable space.',
      },
      {
        id: 'secret-salt',
        text: 'Secrecy of the salt. Argon2id keeps its salt internal, while the SHA-256 scheme has to store the salt next to the hash where the attacker can read it.',
        rationale:
          'An Argon2id hash string contains its salt and parameters in clear text as well. A salt is not a secret; it only has to be unique per password.',
      },
      {
        id: 'reversible',
        text: 'Reversibility. Once the salt is known, a SHA-256 digest can be inverted to recover the password, whereas Argon2id is a one-way function.',
        rationale: 'Both are one-way. Neither is inverted in practice; passwords are recovered by guessing and comparing.',
      },
      {
        id: 'online',
        text: 'Online guessing. Argon2id slows the login endpoint enough that rate limiting and account lockout are no longer required.',
        rationale:
          'Online guessing is limited by throttling and lockout, whatever the hash. The slow hash protects against offline guessing after a leak, and it makes rate limiting more important, because each login attempt now costs the server real work.',
      },
    ],
    answer: 'cost-per-guess',
    explanation:
      'Two properties are often mixed up.\n\n**The salt provides uniqueness.** It defeats precomputed tables, prevents one guess from being tested against every user at once, and hides the fact that two users chose the same password. It does not slow down a single attempt.\n\n**The work factor provides cost.** After a leak the attacker runs an offline dictionary attack: hash a candidate with the user\'s salt and compare. The rate is set by the speed of the function. SHA-256 is designed to be fast, so common hardware tests billions of candidates per second, and human-chosen passwords do not survive that. Argon2id, bcrypt, scrypt and PBKDF2 are designed to be slow and tunable; Argon2id and scrypt additionally require a block of memory per evaluation, which limits how many guesses run in parallel on a GPU or a custom chip.\n\nOWASP currently recommends Argon2id with at least 19 MiB of memory, 2 iterations and parallelism 1, or bcrypt with a work factor of at least 10 (note that bcrypt only uses the first 72 bytes of its input).\n\nMigration does not need the plaintext passwords: wrap the existing digests at once, storing `Argon2id(old SHA-256 digest)`, and replace each entry with a direct Argon2id hash at the user\'s next successful login.',
    productionImplications:
      'Tune the parameters on production hardware so that one verification is as expensive as login latency and capacity allow, and store algorithm and parameters with each hash so that the cost can be raised later by rehashing at login. Password hashing is deliberately expensive, so the login endpoint becomes a resource-exhaustion target: rate-limit it, and make sure memory per hash times concurrent logins fits into the container memory limit. A pepper, a secret key held outside the database and applied to all hashes, adds protection when only the database leaks. Never log request bodies of authentication endpoints.',
    misconceptions: [
      {
        claim: 'A per-user salt makes brute force infeasible.',
        correction: 'It only prevents work from being shared between users. Each individual password can still be attacked at the full speed of the hash function.',
      },
      {
        claim: 'SHA-256 is a secure hash, so it is suitable for passwords.',
        correction:
          'It is secure for integrity. For low-entropy secrets its speed is the weakness, because the attacker can test the whole plausible password space.',
      },
      {
        claim: 'Looping SHA-256 a few thousand times in application code is equivalent.',
        correction:
          'That reinvents PBKDF2 with too few iterations and no memory hardness. Use a vetted implementation of a password hashing function with recommended parameters.',
      },
    ],
    modelAnswer:
      'The salt and the slow hash solve different problems. The salt makes every hash unique, so precomputed tables are useless and each user has to be attacked separately. But it does nothing for the cost of one guess, and SHA-256 is built to be fast: with the table in hand, an attacker tests billions of candidates per second per user, and most human passwords fall. Argon2id is built to be slow and memory-hard, with parameters I can tune, so each guess costs real time and memory and GPUs lose most of their advantage. That is the difference: orders of magnitude fewer guesses per second. For the migration I would wrap the existing digests in Argon2id immediately and rehash properly at each user\'s next login.',
    followUps: [
      {
        prompt: 'How do you migrate several million existing salted SHA-256 hashes without forcing everyone to reset their password?',
        difficulty: 'intermediate',
        keyPoints: [
          'Wrap now: store Argon2id over the existing SHA-256 digest, with a marker for the scheme, so the weak hashes disappear from the table at once',
          'At the next successful login, verify through the wrapped scheme and replace the entry with a direct Argon2id hash',
          'Store algorithm and parameters with each hash so that schemes can coexist',
          'Expire accounts that have not signed in for a long time and require a reset for them',
        ],
      },
      {
        prompt: 'What is a pepper, and where must it be kept to add any protection?',
        difficulty: 'advanced',
        keyPoints: [
          'A secret value applied to every password hash in addition to the per-user salt, for example an HMAC over the hash or encryption of it',
          'It must not be stored in the database: a secrets manager or HSM, so that a database leak alone is not enough for offline guessing',
          'It is not a substitute for a slow hash, and it offers nothing if the application host is compromised as well',
          'Rotation is awkward and must be designed in: versioned peppers, re-wrapping at login',
        ],
      },
    ],
    prerequisites: ['Cryptographic hash functions', 'Dictionary and brute-force attacks'],
    versions: [
      { tech: 'OWASP Password Storage Cheat Sheet', range: 'as of 2026', note: 'Recommended parameters are raised over time; check the current values.' },
    ],
    references: [
      { title: 'OWASP Password Storage Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html', kind: 'official' },
      { title: 'RFC 9106: Argon2 Memory-Hard Function for Password Hashing and Proof-of-Work Applications', url: 'https://www.rfc-editor.org/rfc/rfc9106', kind: 'spec' },
    ],
    hints: ['After a leak, how does an attacker actually recover a password from a salted hash?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'security-crypto-002',
    tags: ['hmac', 'digital-signature', 'tls', 'forward-secrecy', 'certificates'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching security requirements to cryptographic mechanisms',
    prompt:
      'Match each requirement with the cryptographic mechanism that fits it. Each mechanism is used at most once, and two are not used.',
    left: [
      {
        id: 'webhook',
        text: 'A partner must be able to check that a webhook body really came from you and was not altered. The two of you already share a secret key, and nobody else needs to verify.',
      },
      {
        id: 'tokens',
        text: 'Thirty services must be able to verify tokens issued by one identity service, and none of the thirty may be able to create a valid token.',
      },
      {
        id: 'bulk',
        text: 'Gigabytes of records must be kept confidential and tamper-evident at rest, using one key held by the storage service.',
      },
      {
        id: 'session-key',
        text: 'Two parties without a shared secret must agree on a session key over a network that an attacker records, and a later theft of the server\'s long-term private key must not expose the recorded sessions.',
      },
      {
        id: 'server-identity',
        text: 'A client connecting to `api.example.com` for the first time must be sure that the public key presented to it belongs to that host name.',
      },
    ],
    right: [
      { id: 'hmac', text: 'HMAC over the message with the shared key' },
      { id: 'signature', text: 'Digital signature: sign with a private key, verify with the public key' },
      { id: 'aead', text: 'Authenticated symmetric encryption such as AES-GCM' },
      { id: 'ecdhe', text: 'Ephemeral Diffie-Hellman key agreement (ECDHE)' },
      { id: 'certificate', text: 'X.509 certificate chain validated up to a trusted root, including the host name' },
      { id: 'plain-hash', text: 'A SHA-256 digest of the message sent along with it' },
      { id: 'rsa-direct', text: 'Encrypting the data directly with the recipient\'s RSA public key' },
    ],
    pairs: {
      webhook: 'hmac',
      tokens: 'signature',
      bulk: 'aead',
      'session-key': 'ecdhe',
      'server-identity': 'certificate',
    },
    explanation:
      'Each mechanism provides a different property.\n\n- **HMAC** gives integrity and authenticity between parties that share a key. It is fast and simple, but whoever can verify can also produce a valid tag.\n- **Digital signatures** separate the two abilities: only the holder of the private key can sign, anyone with the public key can verify. That is what the token case requires, and why a shared-secret MAC is wrong there.\n- **Authenticated symmetric encryption** (AES-GCM, ChaCha20-Poly1305) gives confidentiality and integrity for bulk data at high speed.\n- **Ephemeral Diffie-Hellman** lets two parties derive a shared key that is never transmitted. Because the key pairs are generated per session and then discarded, the long-term key cannot decrypt recorded traffic later: forward secrecy.\n- **A certificate chain** binds a public key to a name through signatures of authorities that the client already trusts.\n\nTLS 1.3 combines these building blocks, which is why it is called hybrid: the certificate and a signature authenticate the server, ECDHE establishes the session keys, and an AEAD cipher protects the data.\n\nThe unused items are common mistakes. A plain digest has no key, so an attacker who changes the message recomputes it. RSA encryption can only handle inputs smaller than its key size, is slow, and by itself provides no integrity; it is used, if at all, to protect a symmetric key.',
    productionImplications:
      'Most real failures are in the handling, not in the algorithms. Certificate validation breaks when a server does not send its intermediate certificate, when a certificate expires unnoticed, or when the name is missing from the subject alternative names; monitor expiry and automate renewal. Never "fix" such an error by disabling verification, because that removes server authentication completely. Compare MACs with a constant-time function. With AES-GCM a repeated nonce under the same key is catastrophic, so prefer a library or a key management service that manages nonces and envelope encryption for you. A signed token is not confidential: anyone who holds it can read its content.',
    misconceptions: [
      {
        claim: 'TLS encrypts the traffic with the server\'s public key.',
        correction:
          'In TLS 1.3 the server\'s key pair only signs the handshake. The data is encrypted with symmetric keys derived from an ephemeral Diffie-Hellman exchange.',
      },
      {
        claim: 'Signing is encrypting with the private key, so signed data is protected from readers.',
        correction: 'A signature provides integrity and origin. The signed content stays readable unless it is encrypted separately.',
      },
      {
        claim: 'Sending a hash with a message proves that the message was not modified.',
        correction: 'Only if the hash arrives over a channel that the attacker cannot change. Otherwise a keyed MAC or a signature is needed.',
      },
    ],
    modelAnswer:
      'I match them by the property required. The webhook is integrity between two parties that share a key, so an HMAC. The tokens need many verifiers that must not be able to issue, which is exactly the asymmetry of a digital signature. Bulk data at rest with one key is authenticated symmetric encryption such as AES-GCM. Agreeing on a key with forward secrecy is ephemeral Diffie-Hellman, because the session keys cannot be derived from the long-term key later. And knowing that a public key belongs to a host name is the job of a certificate chain up to a trusted root. TLS 1.3 is the combination: certificates and signatures for identity, ECDHE for the keys, an AEAD cipher for the data. A plain hash has no key, and RSA encryption is not meant for bulk data.',
    followUps: [
      {
        prompt: 'What exactly does a client check when it validates a server\'s certificate chain?',
        difficulty: 'intermediate',
        keyPoints: [
          'Each certificate is signed by the next one, up to a root in the client\'s trust store',
          'Every certificate is within its validity period',
          'The requested host name matches a subject alternative name of the leaf certificate',
          'Intermediates are allowed to act as authorities (basic constraints, key usage)',
          'Revocation information where available, such as a stapled OCSP response',
          'The server proves possession of the private key by signing the handshake',
        ],
      },
      {
        prompt: 'Older TLS versions allowed the client to encrypt the session secret with the server\'s RSA public key. Why did TLS 1.3 remove this key exchange?',
        difficulty: 'advanced',
        keyPoints: [
          'No forward secrecy: anyone who recorded the traffic can decrypt it once the server key leaks',
          'RSA encryption padding in TLS was the source of repeated padding-oracle attacks',
          'TLS 1.3 removes static RSA and static Diffie-Hellman: full handshakes use ephemeral (EC)DHE, and only pre-shared-key resumption may skip it (psk_ke mode, without forward secrecy)',
          'Certificates are then used only for authentication by signature',
        ],
      },
    ],
    prerequisites: ['Symmetric and asymmetric keys', 'Hash functions'],
    versions: [{ tech: 'TLS', range: '1.3', note: 'Static RSA key exchange existed up to TLS 1.2 and was removed in 1.3.' }],
    references: [
      { title: 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3', url: 'https://www.rfc-editor.org/rfc/rfc8446', kind: 'spec' },
      { title: 'RFC 2104: HMAC, Keyed-Hashing for Message Authentication', url: 'https://www.rfc-editor.org/rfc/rfc2104', kind: 'spec' },
      { title: 'RFC 5280: Internet X.509 Public Key Infrastructure Certificate and CRL Profile', url: 'https://www.rfc-editor.org/rfc/rfc5280', kind: 'spec' },
      { title: 'OWASP Transport Layer Security Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'security-crypto-003',
    tags: ['secret-management', 'rotation', 'git-history', 'image-layers', 'least-privilege'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Production credentials found in Git and in the image',
    prompt:
      'A code scan finds that the production database password and a payment-provider API key were committed to the service\'s Git repository eight months ago, in an `application-prod.yml` that is also built into the Docker image. The repository is private, about 120 people can read it, and the image is in the internal registry.\n\nWhat do you do now, and how do you change the way this service handles secrets so that the next rotation is routine?',
    rubric: [
      { id: 'rotate-first', text: 'Treats both secrets as compromised and rotates or revokes them; states that deleting the file or rewriting history is not remediation', weight: 3, level: 'must' },
      { id: 'why-exposed', text: 'Explains why Git history and image layers keep the secret: clones, CI caches, registry layers, backups, and everyone with pull access', weight: 2, level: 'must' },
      { id: 'blast-radius', text: 'Investigates use during the exposure window: database and provider audit logs, and what the credentials were allowed to do', weight: 2, level: 'must' },
      { id: 'runtime-injection', text: 'Delivers secrets at run time from a secret manager or the orchestrator, so that the same image runs in every environment and contains none', weight: 2, level: 'must' },
      { id: 'zero-downtime', text: 'Rotates without an outage: overlapping credentials, deploy the new one, verify, then revoke the old', weight: 3, level: 'senior' },
      { id: 'least-privilege', text: 'Narrows the scope: credentials per service and environment, minimal database grants, restricted API key permissions', weight: 2, level: 'senior' },
      { id: 'prevention', text: 'Adds prevention and detection: secret scanning before commit and in CI, push protection, image scanning, a rotation runbook that is exercised regularly', weight: 2, level: 'senior' },
      { id: 'platform-caveats', text: 'Knows the platform caveats: Kubernetes Secrets are only base64-encoded unless encryption at rest is configured, access control on them, environment variables versus mounted files', weight: 1, level: 'senior' },
      { id: 'short-lived', text: 'Moves towards short-lived or dynamic credentials and workload identity, so that nothing long-lived exists to leak', weight: 2, level: 'staff' },
      { id: 'incident', text: 'Handles it as an incident: informs security and the provider as policy requires, records the timeline, considers compliance obligations', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Removes the file in a new commit, or force-pushes rewritten history, and considers the matter closed',
      'Argues that a private repository means the secret was not exposed',
      'Moves the secret into a Dockerfile ARG or ENV, or base64-encodes it, and calls it protected',
      'Changes the password in place and accepts that all instances fail until they are redeployed',
      'Rotates without checking whether the credentials were misused',
    ],
    explanation:
      '**Now: assume compromise.** A secret that has been in Git for eight months exists in every clone, in CI workspaces and caches, in backups, and in every copy of the image, because image layers are as permanent as commits. Removing the file changes none of that. The only remediation is to make the secret worthless: rotate the database password and revoke and reissue the API key. Rewriting history is optional hygiene afterwards.\n\n**Rotate without an outage.** Changing a password in place breaks every running instance. Create the replacement next to the old one (a second database user with the same grants, a second API key), deliver it to the service, roll the instances, confirm that nothing uses the old credential any more, then revoke it.\n\n**Find out what happened.** Check database audit logs and the provider\'s API logs for the whole window for unfamiliar sources or unusual operations, and establish what the credentials could do. Involve the security team; a payment-provider key may bring notification duties.\n\n**Make the next rotation routine.**\n\n- Configuration with secrets leaves the repository and the image. The image is identical for all environments; secrets arrive at run time from a secret manager or from the orchestrator.\n- Each service and environment has its own credentials with minimal permissions, so that a leak is contained.\n- The application can pick up a changed secret, at least by a rolling restart.\n- Secret scanning runs before commits are accepted and in CI, and images are scanned too.\n- The longer-term goal is no long-lived secrets at all: database credentials issued dynamically with a short lifetime, or authentication through the workload\'s platform identity.',
    productionImplications:
      'Rotation that has never been practised will be slow and risky at the moment it is urgent. Schedule it: a credential that is rotated every quarter by a runbook or by automation is one that the team knows how to rotate at 3 a.m. Know your platform: a Kubernetes Secret is base64-encoded, not encrypted, unless encryption at rest is configured for the cluster, and anyone who may read Secrets or create Pods in the namespace can obtain it. Environment variables are convenient but are inherited by child processes and can appear in diagnostic output; mounted files can be updated without recreating the Pod, provided the application reads them again. Keep secrets out of logs, error messages and build arguments, all of which end up in places with far wider access than the secret store.',
    misconceptions: [
      {
        claim: 'Deleting the file and force-pushing removes the secret.',
        correction: 'Clones, forks, CI caches, registry layers and backups still contain it. A leaked secret is dealt with by rotation, not by deletion.',
      },
      {
        claim: 'A private repository is a safe place for production secrets.',
        correction:
          'Everyone with read access, every CI job and every laptop with a clone then holds production credentials, with no audit trail of who used them.',
      },
      {
        claim: 'Kubernetes Secrets are encrypted.',
        correction: 'By default they are stored base64-encoded in etcd. Encryption at rest and tight access control have to be configured.',
      },
    ],
    modelAnswer:
      'I treat both secrets as compromised. Eight months in Git and in image layers means they are in every clone, in CI caches and in the registry, so deleting the file achieves nothing; the fix is rotation. I would rotate without downtime: create a second database user with the same grants and a new API key, deliver them to the service, roll the instances, check that no session uses the old user, then drop it and revoke the old key. In parallel I look at the database and provider logs for the whole period to see whether the credentials were used from anywhere unexpected, and I involve security, because a payment key may have reporting consequences.\n\nThen the structural part. Secrets come out of the repository and out of the image: one image for all environments, with secrets injected at run time from a secret manager. Credentials are per service and per environment, with minimal grants. I add secret scanning as a pre-commit hook and in CI with push protection, so this cannot reach the main branch again. And I make rotation a rehearsed routine, ideally automated. Longer term I would aim for no static password at all: short-lived database credentials issued per instance, or database authentication through the workload identity.',
    followUps: [
      {
        prompt: 'Walk through rotating the database password so that no request fails.',
        difficulty: 'advanced',
        keyPoints: [
          'Do not change the password of the user that is in use; create a second user or role with identical grants',
          'Store the new credentials in the secret manager and roll the service, or let it reload, so that new connections use them',
          'Existing pooled connections stay valid; a maximum connection lifetime phases them out',
          'Verify in the database that no sessions remain under the old user, then disable or drop it',
          'Alternating between two users makes this repeatable and automatable',
        ],
        modelAnswer:
          'The trick is never to change a credential that is in use. I create a second database user with the same privileges and put its credentials into the secret manager. Then I roll the service, so each new instance connects as the new user while the old instances keep working with the old one. Connections that are already open are not affected by any of this, and the pool\'s maximum lifetime retires them over time. When the rollout is complete I check the database\'s session view for connections under the old user; when there are none, I disable that user, watch for errors, and later drop it or keep it as the target of the next rotation. Alternating between two users is what managed rotation features do, and it turns rotation into a routine job.',
      },
      {
        prompt: 'Environment variables or mounted files: how should the secret reach the container, and what are the trade-offs?',
        difficulty: 'advanced',
        keyPoints: [
          'Environment variables are simple and widely supported, but are fixed at process start, inherited by child processes and may show up in dumps and diagnostic endpoints',
          'Mounted files can have restrictive permissions, live in memory-backed volumes, and are updated when the Secret changes (not with subPath mounts)',
          'File updates only help if the application reads the file again or is notified',
          'Either way the value is readable by anyone who can exec into the Pod or read the Secret object, so access control matters more than the delivery form',
        ],
        modelAnswer:
          'Both work; the difference is in exposure and in rotation. Environment variables are the simplest and fit most frameworks, but they are set once at process start, every child process inherits them, and they tend to leak into diagnostic output such as environment dumps. A mounted file can be restricted by file permissions, sits in a memory-backed volume, and is updated by the kubelet when the Secret changes, so the application can pick up a rotated value without a restart if it reads the file again. I prefer files for anything that is rotated, and a secret-store driver if the source is an external manager. I would add that neither protects against someone who may exec into the Pod or read Secrets in the namespace, so access rules matter more than the delivery mechanism.',
      },
      {
        prompt: 'How would you get rid of the long-lived database password altogether?',
        difficulty: 'expert',
        keyPoints: [
          'Dynamic credentials: a secret manager creates a database user per instance with a short lifetime and removes it afterwards',
          'Or identity-based authentication: the workload proves its platform identity and receives a short-lived database token',
          'The bootstrap problem is solved by the platform identity (for example projected service account tokens), not by another stored secret',
          'The connection pool must cope with expiring credentials: connection lifetime below the credential lifetime, new credentials fetched on connect',
          'New dependency: the issuer must be available when connections are opened; in return every instance is individually auditable',
        ],
        modelAnswer:
          'There are two routes. With dynamic secrets, the service asks a secret manager for database access at start-up; the manager creates a database user for that instance with a lifetime of perhaps an hour, renews it while the instance lives, and drops it afterwards. With identity-based authentication, the database trusts the cloud identity system: the Pod\'s service account maps to a cloud role, and the service exchanges that identity for a short-lived authentication token instead of a password. In both cases the first secret is not a secret I store; it is the workload identity the platform gives the Pod. The price is in the application: the pool has to handle credentials that expire, so connection lifetime must stay below the credential lifetime and new connections must fetch current credentials, and the issuer becomes a dependency for opening connections. In return, a leaked credential is useless within the hour and the audit log shows which instance did what.',
      },
    ],
    prerequisites: ['Git history', 'Image layers', 'Database users and grants'],
    versions: [],
    references: [
      { title: 'OWASP Secrets Management Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html', kind: 'official' },
      { title: 'Kubernetes documentation: Secrets', url: 'https://kubernetes.io/docs/concepts/configuration/secret/', kind: 'official' },
      { title: 'Kubernetes documentation: Good practices for Kubernetes Secrets', url: 'https://kubernetes.io/docs/concepts/security/secrets-good-practices/', kind: 'official' },
      { title: 'The Twelve-Factor App: III. Config', url: 'https://12factor.net/config', kind: 'article' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'security-crypto-004',
    tags: ['randomness', 'csprng', 'password-reset', 'python', 'secrets-module'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Reset tokens from two replicas started together',
    prompt:
      'A service generates password-reset tokens. Each replica seeds Python\'s `random` module with its start time in whole seconds. The program simulates two replicas that started in the same second.\n\nWhat does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          import random
          import secrets

          ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789"


          def reset_token(rng):
              return "".join(rng.choice(ALPHABET) for _ in range(20))


          # Two application instances started in the same second, each seeding
          # its generator with the start time in whole seconds.
          start_time = 1764950400
          node_a = random.Random(start_time)
          node_b = random.Random(start_time)

          a1 = reset_token(node_a)
          b1 = reset_token(node_b)
          a2 = reset_token(node_a)

          print(len(a1), a1 == b1, a1 == a2)
          print(len(secrets.token_urlsafe(32)))
        `,
        expectedOutput: '20 True False\n43',
      },
    ],
    options: [
      {
        id: 'same-tokens',
        text: '`20 True False`, then `43`',
        rationale:
          'Correct. Generators seeded with the same value produce the same sequence, so both replicas issue the same first token. Within one generator the sequence moves on, so the second token differs. `token_urlsafe(32)` encodes 32 random bytes in URL-safe Base64 without padding, which is 43 characters.',
      },
      {
        id: 'independent',
        text: '`20 False False`, then `43`',
        rationale:
          'This assumes that two `Random` instances are independent sources. They are deterministic functions of their seed: identical seeds give identical output.',
      },
      {
        id: 'repeats',
        text: '`20 True True`, then `43`',
        rationale: 'The first token is the same across the replicas, but each call advances the generator\'s state, so the next token from the same replica is different.',
      },
      {
        id: 'bytes-length',
        text: '`20 True False`, then `32`',
        rationale:
          'The argument of `token_urlsafe` is the number of random **bytes**, not the length of the result. Base64 turns 32 bytes into 43 characters once padding is removed.',
      },
    ],
    answer: 'same-tokens',
    explanation:
      'Python\'s `random` module is a Mersenne Twister: a fast, statistically good, **deterministic** generator. Everything it produces follows from its seed. Seeding with the start time in seconds leaves very few possibilities: anyone who can estimate when a replica started can try every second in a window and regenerate its token sequence. Two replicas started in the same second, which is normal in a rolling deployment, even issue identical tokens.\n\nThere is a second problem even without a guessable seed: the Mersenne Twister\'s internal state can be reconstructed from enough consecutive outputs, after which all future outputs are predictable. The Python documentation states plainly that the `random` module must not be used for security purposes.\n\nSecurity tokens must come from a **cryptographically secure** generator seeded by the operating system: `secrets.token_urlsafe()` or `secrets.token_bytes()` in Python (PEP 506), `SecureRandom` in Java. `token_urlsafe(32)` gives 256 bits of randomness, encoded as 43 Base64url characters.',
    productionImplications:
      'Search the codebase for `random.` and `java.util.Random` or `Math.random()` near anything named token, code, nonce, password, salt or id that is used for access. Treat reset tokens like passwords: store only a hash, make them single-use, expire them within minutes to an hour, and invalidate outstanding tokens when the password changes. If predictable tokens were ever issued, assume they could have been reproduced, and invalidate them all.',
    misconceptions: [
      {
        claim: 'A random generator seeded with the current time produces unpredictable values.',
        correction: 'The seed has only as much uncertainty as the attacker has about the time, often a few thousand possibilities, which are trivial to try.',
      },
      {
        claim: 'Any generator with good statistical properties is fine for tokens.',
        correction:
          'Statistical quality and unpredictability are different properties. A non-cryptographic generator\'s future outputs can be computed from its past outputs.',
      },
    ],
    modelAnswer:
      'It prints 20 True False and then 43. Two Random instances seeded with the same value produce the same sequence, so both replicas hand out the same first token, and the second token from one replica differs only because its state has moved on. The 43 is 32 bytes in URL-safe Base64 without padding. The lesson is that random is a deterministic Mersenne Twister: seeded with the start second, an attacker can just try nearby seconds and regenerate tokens, and its state can be recovered from outputs anyway. Tokens must come from the secrets module, which uses the operating system\'s secure generator.',
    followUps: [
      {
        prompt: 'How should the reset token be stored and checked on the server?',
        difficulty: 'intermediate',
        keyPoints: [
          'Store a hash of the token (a fast hash such as SHA-256 is enough for 256 random bits), never the token itself',
          'Bind it to the user, with an expiry and a used flag; delete or mark it on first use',
          'Look up by hash so the comparison does not leak timing information about the token',
          'Invalidate all outstanding tokens after a successful reset or password change',
        ],
      },
    ],
    prerequisites: ['Pseudo-random number generators', 'Base64 encoding'],
    versions: [{ tech: 'Python', range: '3.6+', note: 'The `secrets` module was added in Python 3.6 (PEP 506).' }],
    references: [
      { title: 'Python documentation: secrets, generate secure random numbers for managing secrets', url: 'https://docs.python.org/3/library/secrets.html', kind: 'official' },
      { title: 'Python documentation: random (warning against security use)', url: 'https://docs.python.org/3/library/random.html', kind: 'official' },
      { title: 'PEP 506: Adding A Secrets Module To The Standard Library', url: 'https://peps.python.org/pep-0506/', kind: 'spec' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'security-crypto-005',
    tags: ['aes-gcm', 'nonce-reuse', 'authenticated-encryption', 'key-management'],
    difficulty: 'expert',
    format: 'single-choice',
    interaction: 'single',
    title: 'An in-memory nonce counter for AES-GCM',
    prompt:
      'A document service encrypts customer files with AES-256-GCM under one long-lived key loaded from a secret store. To avoid random nonces, it uses a 96-bit counter held in memory that starts at 0 whenever the process starts. The service runs as three replicas and is redeployed several times a week.\n\nWhich statement describes the consequence correctly?',
    options: [
      {
        id: 'both-lost',
        text: 'Nonces repeat across replicas and restarts. A repeated pair reveals the XOR of two plaintexts and exposes the authentication subkey, so forgeries verify.',
        rationale:
          'Correct. From two messages under one nonce an observer can solve for the authentication subkey, after which forged ciphertexts pass verification. Reusing a nonce under the same key breaks both properties GCM provides: confidentiality for the affected messages, and integrity for all messages under the key.',
      },
      {
        id: 'confidentiality-only',
        text: 'Only confidentiality suffers: the XOR of the two plaintexts leaks, but the authentication tag still guarantees that a modified ciphertext is rejected.',
        rationale:
          'The tag is computed with a polynomial in the subkey H, masked by a value that depends on the nonce. Two tags with the same mask give an equation in H that can be solved, so integrity is lost as well.',
      },
      {
        id: 'per-process',
        text: 'Nothing is lost: nonces only need to be unique within one process, because the key, not the nonce, protects messages encrypted by different processes.',
        rationale:
          'Uniqueness is required per key, not per process. All three replicas use the same key, so their counters produce the same nonces.',
      },
      {
        id: 'limit',
        text: 'Repetition only matters after 2^32 messages; below that limit GCM tolerates a repeated nonce, so the design is safe at the current volume.',
        rationale:
          'The 2^32 figure is the NIST limit on invocations per key when nonces are random, chosen to keep the probability of an accidental collision negligible. It does not make any actual repetition safe.',
      },
      {
        id: 'key-recovery',
        text: 'The repeated nonces expose the AES key itself, so every file ever encrypted under that key can be decrypted directly.',
        rationale:
          'Nonce reuse does not reveal the AES key. It reveals the keystream for that nonce and the authentication subkey, which is bad enough, but files under unique nonces stay confidential.',
      },
    ],
    answer: 'both-lost',
    explanation:
      'GCM is counter mode plus a polynomial MAC. Both parts depend on the (key, nonce) pair being unique.\n\n- **Confidentiality.** The ciphertext is the plaintext XORed with a keystream derived from key and nonce. Two messages under the same pair share the keystream, so XORing the ciphertexts gives the XOR of the plaintexts. With any known or guessable content, such as file headers, both are exposed.\n- **Integrity.** The tag is GHASH over the ciphertext with subkey H = AES(K, 0), masked by AES(K, nonce-derived counter block). With the same mask, the difference of two tags is a polynomial in H with known coefficients. Solving it leaves few candidates for H, and with H an attacker can compute valid tags for modified ciphertexts under that nonce. This is Joux\'s "forbidden attack".\n\nHere the counter restarts at 0 in each process and the replicas share the key, so nonce 0, 1, 2 and so on are used again and again.\n\nCorrect designs: random 96-bit nonces with the key rotated well before 2^32 encryptions (NIST SP 800-38D); deterministic nonces that are guaranteed unique per key, for example a replica-unique prefix plus a counter persisted before use; a misuse-resistant mode such as AES-GCM-SIV (RFC 8452); or envelope encryption with a fresh data key per file, where the nonce problem disappears because each key encrypts one message.',
    productionImplications:
      'Nonce management is the most common way to break GCM in practice, and it usually comes from operational details: restarts, cloned virtual machines, multiple replicas, restored snapshots. Prefer a library API that generates the nonce itself, such as Tink\'s AEAD primitive, over hand-built `Cipher` calls. If reuse may already have happened, rotate the key, re-encrypt the data, and treat the integrity of anything accepted under the old key as unproven. Count encryptions per key so that the usage limit is observable.',
    misconceptions: [
      {
        claim: 'A nonce only has to be unpredictable.',
        correction: 'For GCM it has to be unique per key. A predictable counter is fine; a repeated value is not.',
      },
      {
        claim: 'Authenticated encryption protects integrity even when nonces repeat.',
        correction: 'Nonce reuse in GCM leaks the authentication subkey and allows forgeries. Only misuse-resistant modes such as GCM-SIV degrade gracefully.',
      },
    ],
    modelAnswer:
      'Every replica starts its counter at zero after each restart and they all share one key, so nonces repeat constantly. In GCM that is catastrophic in two ways. The keystream repeats, so two ciphertexts under the same nonce XOR to the XOR of their plaintexts. And the tag masks repeat, so an observer can set up an equation in the GHASH subkey, recover it and forge valid ciphertexts. The key itself is not exposed. I would fix it with random 96-bit nonces from a library that handles them, rotating keys before the NIST limit, or with per-file data keys via envelope encryption; GCM-SIV is an option if nonce discipline cannot be guaranteed.',
    followUps: [
      {
        prompt: 'Why does NIST limit AES-GCM with random 96-bit nonces to 2^32 encryptions per key?',
        difficulty: 'expert',
        keyPoints: [
          'Random nonces collide by the birthday bound: the probability grows with the square of the number of messages',
          'With 96-bit nonces and 2^32 messages, the collision probability is about 2^-33, which NIST treats as acceptable',
          'A single collision has the consequences above, so the limit is a key-rotation requirement, not a tolerance',
          'Envelope encryption or key derivation per message avoids the limit in high-volume systems',
        ],
        modelAnswer:
          'It is the birthday bound. With random nonces the chance that two of them collide grows roughly with n squared over 2^97. At 2^32 messages that is about 2^-33, which NIST considers negligible; beyond that it climbs quickly, and one collision is enough to lose the subkey. So it is a rotation requirement. For high volume I would use a data key per object or derive per-message keys so that no single key approaches the limit.',
      },
    ],
    prerequisites: ['Block cipher modes', 'Authenticated encryption', 'XOR properties'],
    versions: [],
    references: [
      { title: 'NIST SP 800-38D: Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC', url: 'https://csrc.nist.gov/pubs/sp/800/38/d/final', kind: 'spec' },
      { title: 'RFC 8452: AES-GCM-SIV: Nonce Misuse-Resistant Authenticated Encryption', url: 'https://www.rfc-editor.org/rfc/rfc8452', kind: 'spec' },
      { title: 'RFC 5116: An Interface and Algorithms for Authenticated Encryption', url: 'https://www.rfc-editor.org/rfc/rfc5116', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-crypto-006',
    tags: ['envelope-encryption', 'kms', 'data-keys', 'encryption-at-rest'],
    difficulty: 'foundational',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Encrypting and later reading a record with a KMS',
    prompt:
      'A service encrypts sensitive records at the application level using **envelope encryption** with a cloud key management service (KMS). The key-encryption key never leaves the KMS.\n\nPut the steps in order, from encrypting a new record to reading it back later.',
    items: [
      { id: 'generate', text: 'Ask the KMS for a new data key under the key-encryption key; it returns the data key both in plaintext and encrypted under the key-encryption key' },
      { id: 'encrypt', text: 'Encrypt the record locally with the plaintext data key, using an authenticated cipher such as AES-GCM' },
      { id: 'store', text: 'Store the ciphertext together with the encrypted data key, and erase the plaintext data key from memory' },
      { id: 'unwrap', text: 'When reading, send the stored encrypted data key to the KMS, which checks the caller\'s permission and returns the plaintext data key' },
      { id: 'decrypt', text: 'Decrypt the record locally and verify its authentication tag before using any of the plaintext' },
    ],
    order: ['generate', 'encrypt', 'store', 'unwrap', 'decrypt'],
    explanation:
      'Envelope encryption uses two levels of keys.\n\n1. The **key-encryption key** (KEK) lives inside the KMS or an HSM and is never exported. The KMS uses it to wrap and unwrap data keys.\n2. A **data key** (DEK) encrypts the actual data, locally in the application. The KMS returns it in two forms: plaintext for immediate use, and wrapped under the KEK for storage.\n\nThe application encrypts with the plaintext DEK, stores the wrapped DEK next to the ciphertext, and discards the plaintext DEK. To read, it asks the KMS to unwrap the stored DEK; this is where access control and audit logging happen, because without the KMS the wrapped key is useless. Then it decrypts locally and verifies the tag, so tampered data is rejected before use.\n\nThis design keeps bulk data out of the KMS (which has request size limits and per-request cost), lets each record or batch have its own key, and makes KEK rotation cheap: only the small wrapped DEKs need re-wrapping, not the data.',
    productionImplications:
      'Every read costs a KMS call unless plaintext data keys are cached briefly, which trades security for latency and cost; cache with short lifetimes and a maximum number of uses. KMS availability becomes a dependency of reads, so plan for throttling and regional outages. Use the encryption context or associated data to bind a wrapped key to the record it belongs to, so that keys cannot be swapped between records. Access to the unwrap operation is the real control: grant it narrowly and alert on unusual use.',
    misconceptions: [
      {
        claim: 'With a KMS, the data is sent to the KMS to be encrypted.',
        correction: 'In envelope encryption only the small data key goes to the KMS. The data itself is encrypted locally with the data key.',
      },
      {
        claim: 'Rotating the master key requires re-encrypting all data.',
        correction: 'Only the wrapped data keys must be re-wrapped, and many KMSs keep old key versions to unwrap existing keys, so rotation can be gradual.',
      },
    ],
    modelAnswer:
      'First I ask the KMS to generate a data key; I get it in plaintext and wrapped under the master key. I encrypt the record locally with the plaintext key using an authenticated cipher, store the ciphertext with the wrapped key, and wipe the plaintext key. To read, I send the wrapped key back to the KMS, which checks my permission, logs the call and unwraps it; then I decrypt locally and verify the tag before trusting anything. The point is that the master key never leaves the KMS, bulk data never goes to it, and access is enforced and audited at the unwrap call.',
    followUps: [
      {
        prompt: 'An attacker obtains a full database backup containing ciphertexts and wrapped data keys. What do they need to read the data, and how do you detect an attempt?',
        difficulty: 'intermediate',
        keyPoints: [
          'They need the KMS to unwrap the data keys, which requires credentials with decrypt permission on the key-encryption key',
          'The backup alone is useless without that permission',
          'KMS audit logs show every unwrap with caller identity, so unusual volume or callers can be alerted on',
          'Encryption context bound to record ids also prevents moving wrapped keys between records',
        ],
      },
    ],
    prerequisites: ['Symmetric encryption', 'Authenticated encryption'],
    versions: [],
    references: [
      { title: 'AWS Key Management Service Developer Guide: AWS KMS cryptography essentials (envelope encryption)', url: 'https://docs.aws.amazon.com/kms/latest/developerguide/kms-cryptography.html', kind: 'official' },
      { title: 'Google Cloud Key Management Service: Envelope encryption', url: 'https://cloud.google.com/kms/docs/envelope-encryption', kind: 'official' },
    ],
    estimatedSeconds: 70,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-crypto-007',
    tags: ['argon2', 'password-hashing', 'capacity-planning', 'denial-of-service'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'CPU cores for password hashing at peak',
    prompt:
      'A login service hashes passwords with Argon2id, m = 64 MiB, t = 3, p = 1. On the production hardware, one hash takes 45 ms of one CPU core and holds its 64 MiB for that time. Peak traffic is 400 login attempts per second, failed attempts included.\n\nIgnoring everything except password hashing, how many CPU cores are busy with hashing at peak, on average?',
    unit: 'cores',
    expected: 18,
    fullWithinPct: 10,
    partialWithinFactor: 2,
    explanation:
      'Each hash keeps one core busy for 45 ms, because p = 1 means a single lane computed by a single thread. The CPU work per second is:\n\n400 hashes/s × 0.045 core-seconds per hash = **18 core-seconds per second**, that is 18 cores busy on average.\n\nThe same number is the average count of hashes in progress (Little\'s law: concurrency = rate × time = 400 × 0.045 = 18), so memory for hashing is about 18 × 64 MiB = 1,152 MiB on average. Bursts above the average need headroom on top of both figures.\n\nThis cost is the point of a memory-hard hash: an attacker with a stolen database pays it for every guess. But it also means that the login endpoint is an expensive operation that anyone on the internet can trigger, including with wrong passwords.',
    productionImplications:
      'Size and protect the hashing capacity separately: a bounded worker pool or semaphore for hashing, so that a flood of logins queues or is rejected instead of exhausting CPU and memory for the whole service. Rate-limit attempts per account and per source before hashing, and reject oversized password inputs early. Do not respond to load by lowering the parameters globally; tune them once against a latency budget (OWASP lists minimum Argon2id settings) and re-hash on login when parameters are raised. Monitor hash latency and queue length as first-class metrics.',
    misconceptions: [
      {
        claim: 'Password hashing cost only matters for the attacker.',
        correction: 'The defender pays the same cost on every login attempt, which makes the login endpoint a cheap way to load the service unless it is rate-limited and isolated.',
      },
      {
        claim: 'Raising p (parallelism) makes each login cheaper.',
        correction:
          'Parallelism spreads one hash over several threads, which can reduce latency, but the total CPU and memory per hash stay about the same.',
      },
    ],
    modelAnswer:
      'Four hundred hashes a second at 45 milliseconds of one core each is 18 core-seconds per second, so about 18 cores on average, and by Little\'s law about 18 hashes in flight, which is roughly 1.1 GiB of memory. I would add headroom for bursts. The bigger point is that this is attacker-triggerable work, so I would put hashing behind a bounded pool, rate-limit per account and per source before hashing, and keep the parameters instead of lowering them under pressure.',
    followUps: [
      {
        prompt: 'An attacker sends 5,000 login attempts per second with random usernames. What happens to this service, and how do you protect it?',
        difficulty: 'advanced',
        keyPoints: [
          'At 45 ms per hash that needs 225 cores, so CPU saturates and legitimate logins time out',
          'Hashing even for unknown usernames is needed to avoid a timing oracle, so the cost cannot be skipped selectively',
          'Rate limiting per source and globally before hashing, with a bounded hashing pool that rejects rather than queues forever',
          'Bot detection or proof-of-work challenges for suspicious traffic; separate capacity so that other endpoints keep working',
        ],
      },
    ],
    prerequisites: ['Password hashing with Argon2', 'Little\'s law'],
    versions: [],
    references: [
      { title: 'RFC 9106: Argon2 Memory-Hard Function for Password Hashing and Proof-of-Work Applications', url: 'https://www.rfc-editor.org/rfc/rfc9106', kind: 'spec' },
      { title: 'OWASP Password Storage Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-crypto-008',
    tags: ['otp', 'totp', 'mfa', 'sms', 'rate-limiting', 'phishing'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Designing one-time codes for high-risk payment actions',
    prompt:
      'You are designing the one-time code step for high-risk actions in a payments app, such as adding a new payee or making a large transfer. Codes have six digits and are either sent by SMS or generated by an authenticator app (TOTP).\n\nDescribe how you would generate, store, deliver, verify and limit the codes, and name the main risks that remain.',
    rubric: [
      { id: 'generation-expiry', text: 'Generates SMS codes with a cryptographically secure generator, with a short expiry (minutes) and single use', weight: 3, level: 'must' },
      { id: 'attempt-limits', text: 'Limits verification attempts per code and per account, and explains why: a six-digit space is small', weight: 3, level: 'must' },
      { id: 'binding', text: 'Binds the code to the user, the action and its parameters (payee, amount), and shows those details in the message', weight: 2, level: 'senior' },
      { id: 'storage', text: 'Stores a hash or HMAC of the code rather than the code, compares in constant time, and does not reveal why verification failed', weight: 2, level: 'senior' },
      { id: 'totp-details', text: 'For TOTP: protects the shared secret at rest, accepts a small window of time steps, and rejects reuse of an already accepted code', weight: 2, level: 'senior' },
      { id: 'residual-risks', text: 'Names residual risks: SIM swap and number porting, real-time phishing relay, SMS pumping fraud; notes that OTPs are not phishing-resistant and proposes passkeys for the highest risk', weight: 3, level: 'staff' },
    ],
    redFlags: [
      'Unlimited verification attempts, or a counter that resets when a new code is sent',
      'Codes generated with a non-cryptographic random generator',
      'A code that is valid for any action rather than the one it was issued for',
      'Treating SMS codes as phishing-resistant',
    ],
    explanation:
      'A strong design treats the code as a short-lived, single-use, action-bound secret with tight attempt limits.\n\n- **Generation and lifetime.** Six digits from a CSPRNG; NIST SP 800-63B requires at least six digits from an approved generator and that an out-of-band secret be used within ten minutes and accepted only once. A few minutes is typical for payments.\n- **Attempt limits.** One million values is small. With five attempts per code the chance of guessing it is 5 in 10^6, but an attacker can request new codes, so the failure count must be per account and must not reset when a new code is issued (SP 800-63B says this explicitly).\n- **Binding.** Store the code with the user, the action type and a hash of its parameters. Verification checks all of them, so a code for "add payee A" cannot authorise "add payee B". The SMS states the action ("Code for new payee ending 4411"), which helps users notice a manipulated request.\n- **Storage and verification.** Keep an HMAC of the code with the expiry and attempt count; compare in constant time; give the same error for wrong, expired and used codes.\n- **TOTP (RFC 6238).** The shared secret is encrypted at rest; accept the current step and at most one earlier step to allow for network delay and clock drift (RFC 6238 section 5.2); record the last accepted step so that the same code cannot be replayed within its window.\n- **Residual risks.** SMS can be redirected through SIM swap or number porting, and NIST classes PSTN delivery as *restricted*. No OTP is phishing-resistant: a fake site can relay a code in real time. Attackers can also request large volumes of codes to run up messaging costs, a pattern the SMS industry calls SMS pumping, so sends need their own limits. For the riskiest actions, WebAuthn passkeys bind the authentication to the real origin.',
    productionImplications:
      'Instrument the flow: codes sent, verified, failed, expired, per country and per account, with alerts on spikes in sends to unusual destinations (SMS pumping) and on failed-verification patterns across many accounts. Rate-limit sends per account, per phone number and per source. Check carrier signals for recent SIM changes where available. Keep the step-up decision risk-based, so that low-risk actions are not burdened and high-risk ones get the strongest available factor.',
    misconceptions: [
      {
        claim: 'A six-digit code expiring in five minutes is secure by itself.',
        correction: 'Without attempt limits the space can be brute-forced quickly, and without action binding a valid code can be used for a different action.',
      },
      {
        claim: 'Two-factor authentication with codes stops phishing.',
        correction: 'A phishing site can ask for the code and relay it within seconds. Only origin-bound authenticators such as WebAuthn resist this.',
      },
    ],
    modelAnswer:
      'I would generate six-digit codes with a secure generator, valid for a few minutes and usable once, and store only an HMAC of the code together with the user, the action and a hash of its parameters, so a code for one payee cannot approve another. Verification is constant-time with one generic error. The attempt limit is essential because a million values is small: a handful of attempts per code, plus a per-account counter that does not reset when a new code is sent. For TOTP I would encrypt the seed, allow one step of tolerance and remember the last accepted step to block replay. The remaining risks are SIM swap for SMS, real-time phishing relay for any code, and SMS pumping fraud, so I would monitor sends and failures and offer passkeys for the highest-risk actions.',
    followUps: [
      {
        prompt: 'With six-digit codes and five attempts per code, what is an attacker\'s chance per code, and how does it change if they can request 1,000 codes for one account?',
        difficulty: 'advanced',
        keyPoints: [
          '5 in 1,000,000 per code, that is 0.0005%',
          'Across 1,000 codes it is about 1,000 × 5 / 10^6 = 0.5%, which is no longer negligible for a valuable account',
          'Hence a per-account failure budget that persists across new codes, and limits on how many codes can be sent',
          'Lock to a stronger recovery path after the budget is spent, and alert',
        ],
        modelAnswer:
          'Per code it is five in a million. If they can get a thousand codes, it becomes roughly half a percent, which is real money for a targeted account. So the limit must be on the account, not the code: failures accumulate across codes, sends are capped per day, and after the budget the account moves to a stronger recovery path with an alert.',
      },
      {
        prompt: 'Customers are being phished by a fake site that relays their codes in real time. What do you change?',
        difficulty: 'expert',
        keyPoints: [
          'OTPs cannot detect a relay, because the code is valid wherever it is typed',
          'Show the action details with the code so users can notice they are approving something else',
          'Move high-risk actions to WebAuthn passkeys, whose signatures are bound to the real origin',
          'Add risk signals: new device, new location, payee age, velocity; hold or review suspicious transfers',
        ],
        modelAnswer:
          'Codes cannot solve this: the user types a valid code into the fake site and the attacker uses it within seconds. Short term, I would put the action details into the message and add risk checks such as new device, new payee and velocity, with holds for suspicious transfers. The real fix is origin-bound authentication: passkeys for high-risk actions, because the browser only produces a signature for our real domain, so the relay gets nothing it can use.',
      },
    ],
    prerequisites: ['Multi-factor authentication', 'HMAC', 'Rate limiting'],
    versions: [{ tech: 'NIST SP 800-63B', range: 'Revision 4 (2025)', note: 'Six-digit minimum, ten-minute validity for out-of-band secrets, PSTN as a restricted authenticator, OTPs not phishing-resistant.' }],
    references: [
      { title: 'NIST SP 800-63B-4: Digital Identity Guidelines, Authentication and Authenticator Management', url: 'https://pages.nist.gov/800-63-4/sp800-63b.html', kind: 'spec', locator: 'Section 3.1.3 (out-of-band authenticators); Section 3.1.4 (OTP); Section 3.2.5 (phishing resistance)' },
      { title: 'RFC 6238: TOTP: Time-Based One-Time Password Algorithm', url: 'https://www.rfc-editor.org/rfc/rfc6238', kind: 'spec', locator: 'Section 5.2, Validation and Time-Step Size' },
      { title: 'RFC 4226: HOTP: An HMAC-Based One-Time Password Algorithm', url: 'https://www.rfc-editor.org/rfc/rfc4226', kind: 'spec', locator: 'Section 7.3 (throttling at the verifier)' },
      { title: 'OWASP Multifactor Authentication Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html', kind: 'official', locator: 'SMS and voice; TOTP; Phishing-resistant authentication' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions', 'rubric', 'explanation'], limitations: 'Read against NIST SP 800-63B-4, RFC 6238, RFC 4226 and OWASP; only the probability arithmetic was run. The term SMS pumping rests on vendor usage. Design guidance is judgement.', fingerprint: '5315b930efebc41e' },
  },
  {
    id: 'security-crypto-009',
    tags: ['cia-triad', 'integrity', 'confidentiality', 'availability'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Which property is lost when a payment request is altered in transit',
    prompt: 'A mobile app sends payment instructions to an API over plain HTTP. A person on the same public Wi-Fi network never reads the traffic for its content, but changes the destination account number in a request before it reaches the server. The server processes the altered request normally.\n\nWhich security property was violated, and what kind of control addresses it?',
    options: [
      { id: 'integrity', text: 'Integrity. The data was modified in transit; TLS, or a MAC or signature, lets the receiver detect that.', rationale: 'Correct. Integrity means information is protected from improper modification. The attacker did not need to read anything to cause harm, so encryption alone is not the point; what matters is that the receiver can detect a changed message.' },
      { id: 'confidentiality', text: 'Confidentiality. The attacker saw the request, so the fix is to encrypt the account numbers stored in the database.', rationale: 'The attack did not depend on reading the content, and encrypting stored data does nothing for a request altered on the network. Confidentiality concerns who may read information.' },
      { id: 'availability', text: 'Availability. The payment was processed normally, so the service stayed available and no property was violated.', rationale: 'Availability is about timely and reliable access, and it was not the problem. Saying nothing was violated ignores that the instruction the server acted on was not the one the user sent.' },
      { id: 'rate-limit', text: 'Availability. The altered request used a legitimate endpoint, so the fix is rate limiting.', rationale: 'Rate limiting protects availability and slows abuse, but the harm here is a modified message, not a lack of capacity.' },
    ],
    answer: 'integrity',
    explanation: 'The three classic goals of information security are **confidentiality** (preserving authorised restrictions on who may read information), **integrity** (guarding against improper modification or destruction) and **availability** (timely and reliable access to and use of information); NIST uses these definitions. Classifying a failure by the property it breaks tells you which family of controls to reach for.\n\nHere the attacker changed data without reading it, which is an integrity failure. TLS gives integrity as well as confidentiality, which is why plain HTTP is the root problem. Where a message must stay verifiable beyond one connection, a MAC (shared key) or a digital signature (key pair) protects it end to end.\n\nThe properties can conflict or be traded: encrypting everything helps confidentiality but a lost key harms availability, and aggressive lockout protects accounts but lets an attacker lock out users.',
    productionImplications: 'When reviewing a design, ask for each data flow which property matters most and what detects violation. Financial data usually needs integrity first; a public status page needs availability first. Name the property in incident reports so that the fix targets the right control.',
    misconceptions: [
      { claim: 'Security is only about keeping secrets, so encryption covers everything.', correction: 'Encryption provides confidentiality. Unencrypted-but-signed data is intact, and encrypted-but-unauthenticated data can still be altered.' },
      { claim: 'Availability is an operations concern, not a security one.', correction: 'Denial of service and resource exhaustion are security failures; the triad lists availability for that reason.' },
    ],
    modelAnswer: 'This is an integrity failure: the attacker modified the instruction without needing to read it. Confidentiality is about who can read data and availability is about access to the service. I would use TLS for the connection and, where the instruction must remain verifiable later, a signature or MAC over the request.',
    followUps: [
      { prompt: 'Name an attack on each of the three properties for a web shop.', difficulty: 'intermediate', keyPoints: ['Confidentiality: leaked customer table or logs with tokens', 'Integrity: tampered prices or altered order totals', 'Availability: request flood or an expensive endpoint that exhausts CPU'] },
    ],
    prerequisites: ['HTTP and HTTPS'],
    versions: [],
    references: [
      { title: 'NIST Computer Security Resource Center Glossary: information security (confidentiality, integrity, availability)', url: 'https://csrc.nist.gov/glossary/term/information_security', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', fingerprint: '264f1bcbb247902b', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Definitions read from the NIST glossary and 44 USC 3552; TLS integrity from general knowledge, not fetched.' },
  },
  {
    id: 'security-crypto-010',
    tags: ['digital-signatures', 'asymmetric-encryption', 'hmac'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Who should hold which key when partners verify invoices',
    prompt: 'A billing service issues signed invoices. Forty partner companies must be able to check that an invoice really came from the billing service and was not changed. No partner should be able to produce an invoice that passes the check.\n\nWhich key arrangement fits?',
    options: [
      { id: 'keypair', text: 'A key pair: the service signs with its private key and partners verify with the public key.', rationale: 'Correct. Anyone with the public key can verify a signature, but only the holder of the private key can create one. That separation is exactly the requirement.' },
      { id: 'shared', text: 'One shared secret key given to all partners, used to compute an HMAC over each invoice they check.', rationale: 'An HMAC proves origin only between parties that share the key, and anyone who can verify can also produce a valid tag. Forty holders mean forty places where invoices can be forged.' },
      { id: 'encrypt-private', text: 'The billing service encrypts the invoice with the partners\' public keys so that only they can read it.', rationale: 'This gives confidentiality towards one partner, not proof of who produced the invoice: anyone can encrypt with a public key.' },
      { id: 'hash', text: 'The billing service publishes a SHA-256 hash of each invoice next to it.', rationale: 'A hash needs no key. An attacker who alters the invoice simply publishes the hash of the altered version.' },
    ],
    answer: 'keypair',
    explanation: '**Symmetric** cryptography uses one shared key for both operations: it is fast and suits bulk data and MACs, but everyone who holds the key can do everything the key allows. **Asymmetric** cryptography uses a key pair. The two main uses are key exchange and **digital signatures**: the private key signs, the public key verifies.\n\nA signature is therefore the right tool when verifiers are many or untrusted and must not be able to forge. A MAC is simpler and faster when two parties already trust each other with the key. Encrypting with a public key gives confidentiality for the key owner; it does not authenticate the sender.',
    productionImplications: 'Use a maintained library and a standard algorithm for signatures, publish the public key through a channel the verifier trusts (for example a certificate or a pinned key set), and plan key rotation so verifiers accept the old and new key for a transition period.',
    misconceptions: [
      { claim: 'A signature is encryption with the private key.', correction: 'A signature scheme signs a digest and is verified with the public key; it is a separate operation from encryption and must not be implemented by hand.' },
      { claim: 'A hash of the document is enough to detect tampering.', correction: 'Without a secret or a signature, the attacker can recompute the hash for the altered document.' },
    ],
    modelAnswer: 'I would use asymmetric signatures. The billing service holds the private key and signs each invoice; partners hold the public key and can verify but cannot sign. A shared HMAC key would let any of the forty forge invoices, and a plain hash gives no protection against someone who recomputes it.',
    followUps: [
      { prompt: 'When would a MAC be the better choice than a signature?', difficulty: 'intermediate', keyPoints: ['Exactly two parties that already share a secret', 'Performance and simplicity matter and nobody else needs to verify', 'Example: a webhook between two services'] },
    ],
    prerequisites: ['Hash functions'],
    versions: [],
    references: [
      { title: 'NIST Computer Security Resource Center Glossary: digital signature', url: 'https://csrc.nist.gov/glossary/term/digital_signature', kind: 'official' },
      { title: 'RFC 2104: HMAC: Keyed-Hashing for Message Authentication', url: 'https://www.rfc-editor.org/rfc/rfc2104', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', fingerprint: '6d182e9872ef3562', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Signature and shared-key MAC claims read against the NIST glossary and RFC 2104. The claim that a signature signs a digest is a simplification.' },
  },
  {
    id: 'security-crypto-011',
    tags: ['hashing', 'encryption', 'base64', 'encoding'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Hashing, encryption and encoding for stored national ids',
    prompt: 'Three developers propose how to "protect" customer national id numbers in a table. The support screen must be able to show the full number to authorised staff.\n\nA: store Base64 of the id. B: store the SHA-256 hash of the id. C: store the id encrypted with AES-GCM, with the key kept in a key management service.\n\nWhich statement is correct?',
    options: [
      { id: 'c-only', text: 'Only C both protects the stored values and allows the application to read them back, because encryption is reversible with the key.', rationale: 'Correct. Encryption is the reversible tool: with the key, the original value is recovered. The key held in a KMS, not in the database, is what keeps a stolen table useless.' },
      { id: 'a-fine', text: 'A is enough: Base64 hides the digits so a casual reader cannot understand them.', rationale: 'Base64 is an encoding that anyone can reverse with no key. It changes representation and gives no confidentiality at all.' },
      { id: 'b-reverse', text: 'B works: the application can recover the id from the hash when authorised staff ask for it.', rationale: 'A hash function is one-way. The application cannot recover the input from the output, so it could never show the number.' },
      { id: 'b-best', text: 'B is the strongest, because hashes cannot be broken, and a hash of the id can be shown instead of the id.', rationale: 'A hash cannot be reversed, but short inputs with a known format, such as national ids, can be guessed and hashed by an attacker, and the screen needs the original value, not a hash.' },
    ],
    answer: 'c-only',
    explanation: 'Three different tools get confused. **Encoding** (Base64, URL encoding) changes representation and needs no key: it is for transport, not protection. A **hash** is a one-way function with no key: it is for fingerprints, integrity checks and, with a slow salted function, passwords, but it cannot give the original back. **Encryption** is reversible with a key: it is the tool when the value must be read back later.\n\nThe requirement decides the tool. Showing the value again needs reversibility, so encryption, and the security then rests on the key, so the key must live outside the data it protects.',
    productionImplications: 'For sensitive columns use authenticated encryption through a vetted library, keep keys in a KMS or similar, and use envelope encryption so keys can be rotated. Where a value never needs to be shown again, a hash (a password hash for secrets people choose) is the better design because there is nothing to steal back.',
    misconceptions: [
      { claim: 'Base64 is a light form of encryption.', correction: 'Base64 is reversible by anyone with no key. It is a binary-to-text encoding.' },
      { claim: 'A hash can be decrypted with the right tool.', correction: 'A hash is not encrypted data. Attackers guess inputs and compare hashes; they do not invert them.' },
    ],
    modelAnswer: 'Only encryption fits, because the screen needs the original number back. Base64 is encoding, with no key and no protection, and a SHA-256 hash is one-way, so nothing could be displayed and short formatted inputs could be guessed. I would encrypt with an authenticated mode, keep the key in a KMS and use envelope encryption for rotation.',
    followUps: [
      { prompt: 'If the system only had to check whether a submitted id matches, would your answer change?', difficulty: 'intermediate', keyPoints: ['A keyed hash or a slow hash could be enough, since the value never has to be shown', 'Low-entropy ids can still be guessed, so a secret key (HMAC) or salt helps', 'Choose by the requirement: read back means encryption'] },
    ],
    prerequisites: ['Hash functions', 'Base64'],
    versions: [],
    references: [
      { title: 'OWASP Password Storage Cheat Sheet: hashing versus encryption', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html', kind: 'official' },
      { title: 'RFC 4648: The Base16, Base32, and Base64 Data Encodings', url: 'https://www.rfc-editor.org/rfc/rfc4648', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', fingerprint: 'a1c500a7836695f2', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Hashing versus encryption read against the OWASP Password Storage cheat sheet and Base64 against RFC 4648 section 12. KMS and AES-GCM advice not checked here.' },
  },
  {
    id: 'security-crypto-012',
    tags: ['secrets-management', 'api-keys', 'rotation'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Where a service should get a third-party API key',
    prompt: 'A new service must call a payment provider with an API key. The team debates how to supply the key to the running containers in production.\n\nWhich approach follows good secrets management?',
    options: [
      { id: 'manager', text: 'Store it in a secrets manager, let the workload fetch it with its own identity, and rotate it regularly.', rationale: 'Correct. The secret is stored centrally with access control and audit, delivered to the workload that needs it and nobody else, and rotation is routine rather than an emergency.' },
      { id: 'env-build', text: 'Set it with `ENV` in the Dockerfile, so that every environment starts with the same value.', rationale: 'The value then lives in an image layer that anyone who can pull the image can read, and changing it needs a rebuild.' },
      { id: 'repo', text: 'Commit it to the private repository, Base64-encoded, so that deployments are fully reproducible.', rationale: 'Base64 is not protection, and everything with repository access, every clone and every CI cache gets the key. A secret in version control must be treated as compromised.' },
      { id: 'shared-doc', text: 'Keep it in the team wiki and paste it into the deployment tool when needed.', rationale: 'Wikis have broad access and no audit of reads, and manual pasting leads to copies in chat and tickets.' },
    ],
    answer: 'manager',
    explanation: 'A secret is only as safe as the weakest place it is stored or copied. Good practice is to **centralise** secrets in a manager with access control and audit, **deliver** them to workloads at run time using the workload\'s own identity, grant each workload only the secrets it needs (least privilege), and **rotate** them, automatically where possible and always when exposure is suspected. Never put secrets in source code or image layers; secret scanning in pre-commit hooks and CI catches mistakes early.\n\nShort-lived, dynamically issued credentials are better still where the backing service supports them, because a stolen credential expires on its own.',
    productionImplications: 'Practise rotation before you need it: a second credential valid in parallel, a rolling deploy, then revoke the old one. Monitor reads of secrets and alert on unusual access. If a secret has been committed anywhere, rotate it; deleting the commit does not undo exposure.',
    misconceptions: [
      { claim: 'A private repository is a safe place for secrets.', correction: 'Private only limits who can clone today. Secrets persist in history, clones, caches and backups and the audience grows over time.' },
      { claim: 'Environment variables are secure by themselves.', correction: 'They avoid source control, but they appear in process listings, crash dumps and image layers unless the platform controls access to them.' },
    ],
    modelAnswer: 'I would store the key in a secrets manager and have the workload fetch it at start-up through its own identity, with a policy that gives it that key only. Nothing goes in the repository or the image. I would rotate on a schedule and immediately on suspected exposure, and use dynamic short-lived credentials where the provider supports them.',
    followUps: [
      { prompt: 'The key was pushed to the repository yesterday. What do you do?', difficulty: 'intermediate', keyPoints: ['Assume compromise and revoke and reissue the key', 'Check provider logs for misuse', 'Remove it from the code and add scanning so it cannot recur'] },
    ],
    prerequisites: ['Environment configuration', 'Containers and images'],
    versions: [],
    references: [
      { title: 'OWASP Secrets Management Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', fingerprint: 'a524be13400137d8', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Read against the OWASP Secrets Management cheat sheet. Claims about environment variables in process listings and crash dumps were not checked against a source.' },
  },
  {
    id: 'security-crypto-013',
    tags: ['hash-functions', 'collision-resistance', 'digital-signatures'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'The hash property a signing service depends on',
    prompt: 'A contract service lets customers upload a document. The service computes the document\'s hash and signs the hash with its private key, and anyone can later verify the signature against a document.\n\nA dishonest customer wants a signature that will also verify for a second document, one the service never saw. The customer can prepare both documents before uploading the first.\n\nWhich property of the hash function is the one that stops this attack?',
    options: [
      { id: 'collision', text: 'Collision resistance: it must be infeasible to find any two different inputs with the same hash.', rationale: 'Correct. The attacker chooses both documents, so a collision of their own choosing is enough: get one signed, and the signature verifies for the other.' },
      { id: 'preimage', text: 'Preimage resistance: given a hash value, it must be infeasible to find an input that produces it.', rationale: 'Preimage resistance protects against someone who only has a hash and wants an input for it. Here the attacker is free to choose both inputs, which is the easier collision problem.' },
      { id: 'second-preimage', text: 'Second preimage resistance: given one input, it must be infeasible to find a different input with the same hash.', rationale: 'This would be the property if the first document were fixed by someone else. Because the attacker prepares both, they need only some colliding pair, not a match for a given document.' },
      { id: 'secrecy', text: 'Keeping the hash function secret, so that the customer cannot compute hashes in advance.', rationale: 'Standard hash functions are public by design, and their security must not depend on the algorithm being secret. Secrecy of a key is what a MAC adds, and it does not apply to public verification.' },
    ],
    answer: 'collision',
    explanation: 'A cryptographic hash function is expected to have three properties, which differ in what the attacker is given:\n\n- **Preimage resistance** (one-way): given a hash value, finding any input that produces it is infeasible.\n- **Second preimage resistance**: given an input, finding a different input with the same hash is infeasible.\n- **Collision resistance**: finding any two different inputs with the same hash is infeasible.\n\nA signature covers the hash, not the document. When the attacker can influence what gets signed, two documents with the same hash give one signature for both, so signatures need **collision resistance**. NIST SP 800-107 says exactly this for digital signatures, and notes that collision resistance is the weakest of the three: for an L-bit hash it is expected to be L/2 bits (128 bits for SHA-256), against L bits for preimage resistance.',
    productionImplications: 'Use an approved hash such as SHA-256 or stronger for signatures, certificates and integrity checks against an attacker. SHA-1 and MD5 are not acceptable where collisions matter; NIST plans to complete its transition away from SHA-1 by the end of 2030. Non-cryptographic hashes (`String.hashCode`, CRC32, MurmurHash) are for hash tables and accidental-corruption checks only: collisions in them are easy to construct.',
    misconceptions: [
      { claim: 'A 256-bit hash gives 256 bits of security against every attack.', correction: 'Against collisions it gives about half the output length, 128 bits for SHA-256, because of the birthday bound.' },
      { claim: 'Any hash with a good spread, such as a hash table\'s, is fine for integrity.', correction: 'Spreading typical keys evenly says nothing about an attacker searching for collisions. Java\'s `String.hashCode` gives "Aa" and "BB" the same value, 2112.' },
    ],
    modelAnswer: 'Collision resistance. The service signs the hash, so if the attacker can make two documents with the same hash, the one signature verifies for both. Because they choose both documents, any collision works, which is a weaker requirement on the attacker than finding a second preimage for a document someone else wrote. That is why signatures need a collision-resistant hash such as SHA-256, and why SHA-1 was retired for signatures.',
    followUps: [
      { prompt: 'Why does truncating SHA-256 to 64 bits for signed identifiers weaken this protection?', difficulty: 'advanced', keyPoints: ['Collision strength is half the digest length', 'A 64-bit digest gives about 32 bits of collision resistance', 'NIST requires the truncated length to be at least twice the needed collision strength'] },
    ],
    prerequisites: ['What a hash function is', 'Digital signatures at a high level'],
    versions: [],
    references: [
      { title: 'NIST SP 800-107 Rev. 1: Recommendation for Applications Using Approved Hash Algorithms', url: 'https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-107r1.pdf', kind: 'official', locator: 'Sections 3, 4.2 and 5.2' },
      { title: 'NIST Computer Security Resource Center glossary: collision resistance', url: 'https://csrc.nist.gov/glossary/term/collision_resistance', kind: 'official' },
      { title: 'NIST: Transitioning away from SHA-1 for all applications (2022)', url: 'https://csrc.nist.gov/news/2022/nist-transitioning-away-from-sha-1-for-all-apps', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], fingerprint: 'aace4ef924785785', limitations: 'Properties, L and L/2, truncation and signature need read in NIST SP 800-107r1 s4.1, 5.2 and the 2022 SHA-1 notice; Java hashCode of "Aa" and "BB" (2112) run on Java 17. SHA-1 retirement for signatures in the model answer is from NIST background only.' },
  },
  {
    id: 'security-crypto-014',
    tags: ['privacy-by-design', 'data-minimisation', 'data-deletion', 'backups', 'encryption-scope'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A deletion request across every copy of a user\'s data',
    prompt:
      "Stridely, a fictional coaching app, receives a request from a user to delete their account and all their data. The service stores:\n\n- PostgreSQL (primary and one read replica): `users` (e-mail, name, date of birth, phone, home address, coach notes), `workouts`, `payments`;\n- Redis: cached profiles for 24 hours;\n- Kafka: `workout-logged` events, retained 30 days, and a compacted `user-profiles` topic keyed by user id;\n- a search index of coach notes;\n- a nightly export of all tables to an analytics warehouse;\n- daily database backups, kept 35 days;\n- application logs that contain the e-mail address on every login, kept 90 days;\n- a third-party help desk with support tickets.\n\nThe product lead adds: \"Our data is in an EU region and encrypted, so we are compliant anyway.\"\n\nMap where this user's personal data lives, say which fields you would not collect or keep at all, design the deletion for each store with a timeline, explain how you would confirm it, and answer the product lead.",
    rubric: [
      { id: 'map', text: 'Maps every copy, including the less obvious ones: replica, cache, both Kafka topics, search index, warehouse, backups, logs and the help desk', weight: 3, level: 'must' },
      { id: 'minimise', text: 'Questions the data itself: fields with no purpose (home address or date of birth if coaching does not need them), e-mail addresses in logs replaced by a user id, shorter retention where possible', weight: 2, level: 'must' },
      { id: 'per-store', text: 'Gives a deletion approach per store: delete in the primary (replica follows), evict the cache, a tombstone for the compacted topic and expiry or per-user keys for the retained topic, delete from the index, a deletion job in the warehouse, a deletion request to the help desk through its API', weight: 3, level: 'must' },
      { id: 'backups', text: 'Treats backups honestly: they are normally not edited in place; data expires with backup retention, and a restore re-applies recorded deletions before the data is used again', weight: 3, level: 'must' },
      { id: 'timeline-proof', text: 'States a timeline (immediate for live stores, up to the retention period for backups and logs) and how completion is confirmed: per-store checks, an audit record without the deleted data, a reply to the user that says what remains and until when', weight: 2, level: 'senior' },
      { id: 'encryption-region', text: 'Answers the product lead accurately: transport and at-rest encryption protect against other threats, but the operator and every system that decrypts can still read the data, so they do not delete or minimise anything; a region decides where data is stored, not whether processing is lawful, minimal or deleted on time; compliance is a legal assessment for counsel', weight: 2, level: 'senior' },
      { id: 'exceptions', text: 'Recognises that some records may have to be kept for a legal obligation, such as payment records, and that this is confirmed with counsel and limited to the fields required', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Deletes only the primary database rows',
      'Claims the data is gone from backups immediately, or proposes editing backups by hand',
      'Accepts region choice or encryption as a compliance argument',
      'Keeps logging e-mail addresses because logs expire eventually',
    ],
    explanation:
      "**Map the copies first.** Deletion fails where nobody knew a copy existed. Here the user's data is in the primary and its replica, the profile cache, two Kafka topics (the compacted profile topic and 30 days of events), the search index of coach notes, the warehouse, 35 days of backups, 90 days of logs and a third-party help desk.\n\n**Minimise before deleting.** The GDPR defines personal data as any information relating to an identified or identifiable natural person (Article 4(1)) and asks that it be adequate, relevant and limited to what is necessary for the purpose (Article 5(1)(c)) and kept in identifiable form no longer than necessary (Article 5(1)(e)). Whatever the legal regime, the engineering lesson holds: every field you do not collect is a field you never have to delete. Does coaching need a home address or a date of birth? Logs should carry a user id, not an e-mail address.\n\n**Per store.**\n\n- Primary: delete the user's rows (or the whole account cascade); the replica follows through replication.\n- Cache: evict the keys now rather than waiting up to 24 hours.\n- Compacted topic: write a tombstone (a null value) for the user's key; compaction removes earlier values later, not instantly.\n- Retained events: they expire after about 30 days, plus up to the time until their log segment rolls, because Kafka deletes whole segments. If that is too long, avoid putting personal data in events, or encrypt each user's events with a per-user key and delete the key (crypto-shredding); whether that counts as erasure is a question for counsel.\n- Search index: delete the user's documents.\n- Warehouse: a deletion job keyed by user id, run after the nightly export, or exports that already exclude deleted users.\n- Backups: normally immutable. The data expires when the last backup containing it ages out (35 days). Keep a list of deleted user ids, outside the backups, and re-apply it after any restore before the data is used.\n- Logs: expire after 90 days; stop writing e-mail addresses now.\n- Help desk: request deletion through the vendor's API or process.\n\n**Confirm and answer.** Check each store, keep an audit record that the deletion happened (without the deleted data), and tell the user what was deleted and what remains until when (backups, logs).\n\n**The product lead.** Encryption in transit and at rest protects against eavesdroppers and stolen disks; the operator and every service that decrypts still read the data, and none of it is deleted or minimised by encryption. Article 32 lists encryption as one possible security measure, not as compliance. A region decides where the data is stored, not whether it is collected for a purpose, kept no longer than needed, or deleted on request. Whether the service is compliant is a legal assessment, not an engineering claim.",
    productionImplications:
      'Make deletion a designed feature rather than a script written per request: a registry of stores that hold personal data with an owner and a deletion method each, a deletion workflow that fans out to all of them and records completion, and a suppression list applied after restores. Adding a new store, topic or export should require its entry in the registry. Keep personal data out of events and logs where an id will do; it is far cheaper than deleting it later.',
    misconceptions: [
      { claim: 'Encrypted data does not need to be deleted.', correction: 'Whoever holds the key can read it, and the operator usually holds the key. Only deleting the data, or provably every copy of its key, removes it.' },
      { claim: 'Hosting in an EU region makes a service GDPR compliant.', correction: 'Location is one factor among many. Purpose, minimisation, retention, deletion, security and processor terms are separate obligations, and compliance is a legal assessment.' },
      { claim: 'Deleting the database rows deletes the user.', correction: 'Caches, replicas, events, indexes, warehouses, backups, logs and third parties hold copies that each need their own deletion path.' },
    ],
    modelAnswer:
      "I would start with a map, because deletion fails at the copy nobody knew about: the primary and replica, the profile cache, both Kafka topics, the search index of coach notes, the warehouse, the backups, the logs and the help desk. Before designing deletion, I would cut what we collect: if coaching does not need a home address or date of birth, stop storing them, and log user ids instead of e-mail addresses. Then per store: delete in the primary and let the replica follow; evict the cache; tombstone the user's key in the compacted topic; let the 30-day events expire, or better keep personal data out of them or encrypt them per user and delete the key; delete from the search index; run a deletion job in the warehouse; and ask the help desk vendor to delete through its API. Backups I would not edit: the data ages out in 35 days, and a suppression list of deleted ids is re-applied after any restore. I would confirm each store, record that it was done, and tell the user what remains until when. To the product lead: encryption protects against eavesdroppers and stolen disks, but we can still read and keep the data, and a region says where it lives, not whether we may keep it. Whether we are compliant is a question for counsel, not something the architecture proves.",
    followUps: [
      {
        prompt: 'Payments must be kept for several years for tax reasons. How does that change the deletion?',
        difficulty: 'intermediate',
        keyPoints: [
          'Some data may be kept because of a legal obligation; confirm which with counsel',
          'Keep only the fields the obligation needs, separated from the rest of the profile',
          'Restrict access to those records and delete them when the retention period ends',
          'Tell the user what is kept and why',
        ],
        modelAnswer:
          'I would confirm with counsel exactly which records the obligation covers, then keep only those fields, separated from the profile, with restricted access and an expiry at the end of the period. Everything else is deleted as planned, and the reply to the user says what is kept, why and until when.',
      },
      {
        prompt: 'A restore from a 20-day-old backup is needed after a bad migration. What stops deleted users from coming back?',
        difficulty: 'advanced',
        keyPoints: [
          'A suppression list of deleted user ids stored outside the backups',
          'Re-apply the deletions after the restore and before the data is used or exported',
          'Make the restore runbook include the step, and test it',
          'Check downstream copies rebuilt from the restored data',
        ],
        modelAnswer:
          'The deletions are recorded as a list of user ids outside the backups. The restore runbook re-applies that list before the restored database serves traffic or feeds the warehouse, search or Kafka, and we test that step in restore drills, not only during an incident.',
      },
    ],
    prerequisites: ['Personal data', 'Data replication and backups', 'Event streaming retention'],
    versions: [],
    references: [
      { title: 'Regulation (EU) 2016/679 (General Data Protection Regulation)', url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng', kind: 'official', locator: 'Article 4(1) definition; Article 5(1)(c) and (e); Article 17; Article 32(1)(a)' },
      { title: 'NIST Privacy Framework', url: 'https://www.nist.gov/privacy-framework', kind: 'official' },
      { title: 'Apache Kafka documentation: log compaction', url: 'https://kafka.apache.org/documentation/#compaction', kind: 'official' },
    ],
    estimatedSeconds: 1080,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'acccd23d4fd50f77',
    },
  },
  {
    id: 'security-crypto-015',
    tags: ['privacy-by-design', 'encryption-scope', 'end-to-end-encryption', 'encryption-at-rest', 'tls'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Who can read data that is encrypted in transit and at rest',
    prompt:
      "A hosted notes service (fictional) says: \"Your notes are encrypted in transit with TLS and at rest with AES-256 on our storage.\" The service lets users search their notes on the server and merges edits from several devices on the server.\n\nWhich statement about who can read the notes is correct?",
    options: [
      {
        id: 'operator-reads',
        text: 'The service and anyone holding its keys can read the notes; end-to-end encryption would exclude them but break server-side search and merging.',
        rationale:
          'Correct. TLS protects the connection and storage encryption protects disks and backups from someone who steals them. The service decrypts to search and merge, so it can read. End-to-end encryption keeps keys only on users\' devices, which is exactly what rules out server-side search and merging of plaintext.',
      },
      {
        id: 'at-rest-excludes',
        text: 'Nobody but the user can read the notes: encryption at rest means the operator stores only ciphertext it cannot decrypt, so this is end-to-end encryption.',
        rationale:
          'The storage keys are held by the service, which decrypts transparently whenever it reads. Storage encryption protects against stolen disks, not against the operator; calling it end-to-end is a false claim.',
      },
      {
        id: 'tls-excludes',
        text: 'Only the network provider is excluded: TLS hides notes on the wire, while at rest any other customer of the cloud provider can read them.',
        rationale:
          'Storage encryption and access control exist precisely to keep other tenants and stolen media out. The readers that remain are the service and whoever holds its keys.',
      },
      {
        id: 'aes-strength',
        text: 'AES-256 makes the notes unreadable to the operator as well as to attackers, because a 256-bit key cannot be brute-forced; only the user knows it.',
        rationale:
          'Key strength says nothing about who holds the key. Here the service holds it, so the service can read the notes however strong the cipher is.',
      },
    ],
    answer: 'operator-reads',
    explanation:
      "Ask who holds the keys at each point.\n\n- **In transit (TLS):** the connection is encrypted between the user's device and the service's endpoint. The service decrypts on arrival.\n- **At rest (storage encryption):** disks, snapshots and backups are encrypted with keys the service or its cloud provider manages. Anyone who steals the media gets ciphertext; the service reads plaintext transparently.\n- **End to end:** data is encrypted on the user's devices with keys the service never has. The service stores and forwards ciphertext and cannot read it, which also means it cannot search, merge, validate or index the plaintext.\n\nThe service in the prompt searches and merges on the server, so it must be able to read the notes: it is not end-to-end encrypted, whatever the key length. The Academy's own optional cloud sync states the same thing plainly: HTTPS and the provider's storage encryption are not end-to-end encryption, and the provider and the project owner can read synced data.",
    productionImplications:
      'Describe encryption by who can read the data, not by algorithm names. If users should be told not to store secrets, say so where they type. If end-to-end encryption is a requirement, plan for its costs: client-side key management and recovery, no server-side search or merge of plaintext, and harder support and abuse handling.',
    misconceptions: [
      { claim: 'Encryption at rest keeps the operator from reading the data.', correction: 'The operator holds or controls the keys and decrypts transparently. At-rest encryption protects stolen media and backups.' },
      { claim: 'A stronger cipher means fewer people can read the data.', correction: 'Who can read depends on who holds the keys. Cipher strength only matters against those who do not.' },
    ],
    modelAnswer:
      'I ask who holds the keys. TLS protects the connection and the service decrypts on arrival; storage encryption protects disks and backups, and the service decrypts when it reads. So the service, its operators and anything with its keys can read the notes, and the server-side search and merge prove it. End-to-end encryption would keep the keys on users\' devices only, which excludes the operator but also rules out searching and merging plaintext on the server.',
    followUps: [
      {
        prompt: 'The team wants end-to-end encryption but keeps server-side search. What are the options and their costs?',
        difficulty: 'advanced',
        keyPoints: [
          'Search on the client over decrypted local data, at the cost of syncing everything to each device',
          'Encrypted search schemes leak access patterns and are complex; they need specialist review',
          'Key management and recovery become the users\' problem: a lost key means lost data',
          'Keep the claim honest until the design really excludes the operator',
        ],
      },
    ],
    prerequisites: ['TLS', 'Symmetric encryption', 'Key management'],
    versions: [],
    references: [
      { title: 'OWASP Cryptographic Storage Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html', kind: 'official' },
      { title: 'OWASP Transport Layer Security Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html', kind: 'official' },
      { title: 'RFC 9420: The Messaging Layer Security (MLS) Protocol', url: 'https://www.rfc-editor.org/rfc/rfc9420', kind: 'spec', locator: 'Abstract: end-to-end means messages are accessible only to the communicating endpoints, not to the servers that deliver them' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'c50888461b7a40f5',
    },
  },
  {
    id: 'security-crypto-016',
    tags: ['privacy-by-design', 'data-minimisation', 'personal-data', 'logging'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Reviewing a sign-up feature for data minimisation',
    prompt:
      "A fictional language-learning app adds accounts so that progress syncs across devices. The design proposes to store or emit the following. The only purpose is syncing progress and letting users sign in.\n\nWhich changes **reduce the personal data** without losing that purpose? Select all that apply.",
    options: [
      {
        id: 'drop-birthdate',
        text: 'Drop the date of birth and home address fields from the sign-up form, since neither is needed to sign in or sync progress.',
        rationale: 'Correct. A field with no purpose is not collected; nothing then has to be protected, copied or deleted later.',
      },
      {
        id: 'log-ids',
        text: 'Log the internal account id on each sync instead of the user\'s e-mail address.',
        rationale: 'Correct. An account id is still pseudonymous personal data, but it serves the same debugging purpose, reveals nothing on its own outside the system, and keeps contact data out of logs, which are copied widely and kept long.',
      },
      {
        id: 'local-theme',
        text: 'Keep device-only preferences, such as the colour theme, on the device instead of uploading them.',
        rationale: 'Correct. Data with no cross-device purpose does not need to leave the device.',
      },
      {
        id: 'encrypt-instead',
        text: 'Keep every proposed field but encrypt the database at rest, which has the same effect as not collecting them.',
        rationale:
          'Storage encryption protects stolen media. The service still holds, reads and must eventually delete every field; minimisation means not collecting what has no purpose.',
      },
      {
        id: 'hash-email-everywhere',
        text: 'Store a SHA-256 hash of the e-mail address in logs and analytics, because a hash of personal data is no longer personal data.',
        rationale:
          'A hash of an e-mail address is linkable and can be reversed by hashing candidate addresses; it is still information about an identifiable person. Use an internal id where one is needed, or leave the field out.',
      },
    ],
    answer: ['drop-birthdate', 'log-ids', 'local-theme'],
    explanation:
      "**Data minimisation** means collecting and keeping only what a stated purpose needs. The GDPR's wording, used here only as a definition, is that personal data should be \"adequate, relevant and limited to what is necessary\" for the purposes (Article 5(1)(c)).\n\n- A date of birth and an address serve neither signing in nor syncing: do not collect them.\n- Logs need to correlate events, which an internal id does. The id is still personal data, pseudonymous in the sense of Article 4(5) only while the mapping to the person is kept separately, but it reveals far less than an e-mail address in a store that is copied, retained and hard to purge.\n- Device-only preferences need not leave the device; the Academy's optional sync keeps the theme and last-export date on the device for the same reason, and starts new settings as device-specific.\n\nEncryption is a security control for the data you keep, not a substitute for keeping less. A plain hash of an e-mail address is still linkable to the person and can be matched by hashing guesses, so it does not make the data anonymous.",
    productionImplications:
      'Make the purpose of each field part of the design review, and default new fields and settings to not collected or device-only. Lint logging calls for known personal fields. Every field removed now is one less thing for deletion requests, breach notifications and retention policies later.',
    misconceptions: [
      { claim: 'Encrypting personal data makes collecting it harmless.', correction: 'The service can still read it and must still protect, retain and delete it. Minimisation is about not holding it.' },
      { claim: 'Hashing an identifier anonymises it.', correction: 'A hash is a stable, linkable pseudonym, and low-entropy inputs such as e-mail addresses can be recovered by hashing candidates.' },
    ],
    modelAnswer:
      'I keep only what signing in and syncing need. Date of birth and address go. Logs use the internal account id instead of the e-mail. Device-only preferences such as the theme stay on the device. Encrypting the extra fields does not count, because we would still hold and read them, and a hash of the e-mail is still a linkable identifier that can be matched by hashing guesses.',
    followUps: [
      {
        prompt: 'Marketing asks to keep the date of birth "for future features". How do you respond?',
        difficulty: 'intermediate',
        keyPoints: [
          'Collect a field when a concrete purpose exists, not in advance',
          'Every field held adds protection, retention and deletion work',
          'When the feature exists, ask for it then, with its purpose stated',
          'Escalate the purpose question to whoever owns privacy decisions',
        ],
      },
    ],
    prerequisites: ['Personal data', 'Logging practice'],
    versions: [],
    references: [
      { title: 'Regulation (EU) 2016/679 (General Data Protection Regulation)', url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng', kind: 'official', locator: 'Definitions only: Article 4(1), 4(5); Article 5(1)(c)' },
      { title: 'OWASP Logging Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html', kind: 'official', locator: 'Data to exclude' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'da025b55caf16eca',
    },
  },
  {
    id: 'security-crypto-017',
    tags: ['privacy-by-design', 'data-residency', 'compliance', 'hosting-region'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'A hosting region and a privacy claim',
    prompt:
      "A team moves its database to a cloud region in Frankfurt and enables storage encryption. It proposes to add to its privacy notice: \"Because our data is hosted in the EU and encrypted, the service keeps personal data only as long as necessary and complies with the GDPR.\"\n\nStatement: **The region and the encryption are enough to support that sentence.**",
    answer: false,
    explanation:
      "False. A hosting region decides where the data is stored; storage encryption protects disks and backups. Neither decides whether data is collected for a purpose, limited to what that purpose needs, kept no longer than necessary, deleted on request, or shared with processors on suitable terms. The GDPR states storage limitation as its own principle (personal data kept in identifiable form no longer than necessary, Article 5(1)(e)), and Article 32 lists encryption as one possible security measure, not as compliance.\n\nWhether a service complies with a law is a legal assessment, not something an architecture choice proves. The accurate statements are factual ones: where the data is stored, who can read it, how long it is kept and how to delete it. The Academy's own sync setup guide takes this line: it suggests an EU region for those who prefer data in the EU and says that choosing a region is not a compliance claim.",
    productionImplications:
      'Keep privacy notices factual and owned by someone who can check them. Engineering contributes the facts (locations, readers, retention, deletion paths); legal counsel decides what compliance statements, if any, the organisation makes.',
    misconceptions: [
      { claim: 'Hosting in the EU makes a service GDPR compliant.', correction: 'Location is one factor. Purpose, minimisation, retention, deletion, security and processor terms are separate obligations.' },
      { claim: 'Encryption satisfies data protection law.', correction: 'Encryption is a security measure for data you hold. It does not limit what you collect or how long you keep it.' },
    ],
    modelAnswer:
      'False. The region says where the data is and encryption protects stored media, but neither says anything about how long we keep data, why we collect it, or how we delete it. Storage limitation is its own principle, and compliance is a legal assessment. I would write what we can state as fact: where the data is, who can read it, how long we keep it and how to delete it.',
    followUps: [
      {
        prompt: 'What facts would you give counsel so they can judge the notice?',
        difficulty: 'intermediate',
        keyPoints: [
          'A data map: fields, purposes and every copy, including backups, logs and vendors',
          'Retention per store and the deletion path for each',
          'Who can read the data, including the provider and operators',
          'Where the data is stored and which processors are involved',
        ],
      },
    ],
    prerequisites: ['Personal data', 'Encryption at rest'],
    versions: [],
    references: [
      { title: 'Regulation (EU) 2016/679 (General Data Protection Regulation)', url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng', kind: 'official', locator: 'Definitions and principles only: Article 5(1)(e); Article 32(1)(a)' },
    ],
    estimatedSeconds: 50,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'dc8ffb25d604f9c8',
    },
  },
  {
    id: 'security-crypto-018',
    tags: ['password-hashing', 'argon2', 'bcrypt', 'rehash-on-login', 'pepper'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Reviewing a password-storage upgrade plan',
    prompt:
      "A fictional service has stored bcrypt hashes with work factor 10 since 2019 and allows passphrases of up to 128 characters. The team adopts Argon2id with m = 19 MiB, t = 2, p = 1. You review its plan.\n\nWhich items are **sound**? Select all that apply.",
    options: [
      {
        id: 'rehash-at-login',
        text: 'After a successful login against an old bcrypt hash, hash the supplied password with Argon2id and a new salt, and replace the stored value.',
        rationale:
          'Correct. A successful login is the only moment the plaintext is available, so it is when a hash can be upgraded. The stored string records its algorithm and parameters, so the service knows which hashes are out of date.',
      },
      {
        id: 'inactive-users',
        text: 'Let inactive accounts keep their bcrypt hashes until their next login, and set a date after which any left are expired and need a reset.',
        rationale:
          'Correct. bcrypt at cost 10 already meets the OWASP minimum, so these hashes can wait for the next login; a final expiry date is optional tidying. Expiring or layering at once matters for legacy schemes below the minimum, such as MD5 or SHA-1, and OWASP notes that layered hashes can be easier to crack.',
      },
      {
        id: 'bytes-not-chars',
        text: 'Account for bcrypt reading only 72 bytes in most implementations: rehash long passphrases in full at login, without capping new Argon2id ones.',
        rationale:
          'Correct. A 128-character passphrase can be well over 72 bytes in UTF-8, and its bcrypt hash accepts any input sharing the first 72 bytes. Rehashing at login hashes the full passphrase with Argon2id, which has no such limit; capping all passwords at 72 bytes would protect nothing new and lock out users with longer passphrases.',
      },
      {
        id: 'batch-convert',
        text: 'Run a batch job tonight that turns every stored bcrypt hash into a direct Argon2id hash of the password, so that all users move at once.',
        rationale:
          'A direct Argon2id hash needs the password, which the service does not have. A batch job can only wrap the old hash, which must still be replaced at the next login.',
      },
      {
        id: 'cheap-params',
        text: 'To keep logins fast after the move, use Argon2id with m = 4 MiB, t = 1, p = 1 instead of the agreed parameters.',
        rationale:
          'That is below every OWASP minimum option for Argon2id, whose cheapest-memory listing is 7 MiB with t = 5. Trade memory for iterations among the listed options, or add capacity; do not drop below the minimum.',
      },
      {
        id: 'global-salt',
        text: 'Replace per-user salts with one random salt kept in the configuration, because a salt that the attacker cannot read is stronger.',
        rationale:
          'A salt is not meant to be secret; it must be unique per password so that equal passwords hash differently and guesses cannot be shared across users. A shared secret is a pepper, and it adds to per-user salts rather than replacing them.',
      },
      {
        id: 'pepper-in-table',
        text: 'Add a pepper stored in the users table next to each hash, and rotate it yearly; rotation needs no action from users.',
        rationale:
          'A pepper only helps if it does not leak with the database, so OWASP says it must be stored separately from the password database. Changing it also cannot be done without the passwords: OWASP notes it forces the affected users to reset.',
      },
    ],
    answer: ['rehash-at-login', 'inactive-users', 'bytes-not-chars'],
    explanation:
      "**Rehash at login.** You cannot recompute a password hash without the password. OWASP's usual approach to raising the cost is to wait for the user's next successful login, verify with the stored parameters, then hash again with the current ones. This needs self-describing hash strings, which bcrypt and Argon2id produce.\n\n**Users who never return.** bcrypt at cost 10 already meets the OWASP minimum, so their hashes can wait for the next login; an eventual expiry date is optional. OWASP's advice to expire legacy hashes, or to use them as input to the stronger algorithm (a layered hash, which can be easier to crack and should be replaced at the next login), matters for schemes below the minimum, such as MD5 or SHA-1.\n\n**bcrypt's 72 bytes.** Most bcrypt implementations read only the first 72 bytes, counted in bytes: a UTF-8 character can take up to four. OWASP advises a 72-byte maximum for passwords hashed with bcrypt. Here no new password is hashed with bcrypt, so a global cap protects nothing and would lock out users whose existing passphrases are longer. The fix is rehash at login, which stores an Argon2id hash of the full passphrase.\n\n**What does not work.** A batch conversion to direct Argon2id hashes is impossible without the passwords. Argon2id with 4 MiB and t = 1 is below every OWASP minimum option. A global salt removes the uniqueness that salts exist for. A pepper stored in the same table as the hashes leaks together with them, and changing a pepper forces affected users to reset; it is an optional extra on top of a strong password hash.",
    productionImplications:
      'Use a library encoder that writes self-describing hashes and can report that one needs upgrading, so rehash at login is a few lines of code. Track how many hashes are still on old parameters, and set a date after which the remaining ones are expired. Measure the new cost on production hardware and check that memory per hash times concurrent logins fits the container limit.',
    misconceptions: [
      { claim: 'Stored password hashes can be upgraded in bulk.', correction: 'Only by layering a new hash over the old one; a direct new hash needs the plaintext, which is available only at login.' },
      { claim: 'A salt works better if it is secret.', correction: 'A salt only has to be unique per password. A secret applied to all hashes is a pepper, which is an optional addition.' },
      { claim: 'bcrypt accepts passwords of any length.', correction: 'In most implementations it only uses the first 72 bytes of its input.' },
    ],
    modelAnswer:
      'Rehash at login is right: verify against the old bcrypt hash, then store an Argon2id hash of the full password just supplied. That also fixes long passphrases, which most bcrypt implementations read only to 72 bytes; I would not cap passwords at 72 bytes, because new hashes are Argon2id and the cap would lock out existing users. bcrypt at cost 10 meets the OWASP minimum, so inactive accounts can wait, with an optional final expiry. A batch conversion to direct Argon2id is impossible without the passwords, 4 MiB with t = 1 is below the minimum, a global salt defeats the point of salting, and a pepper stored in the users table leaks with it and cannot be rotated without resets.',
    followUps: [
      {
        prompt: 'Security wants to add a pepper next year. What do you need to decide first?',
        difficulty: 'intermediate',
        keyPoints: [
          'Where it is kept: outside the database, such as a secrets manager or HSM',
          'Which hashes it applies to, and how hashes record whether they use it',
          'What happens if it leaks: changing it forces affected users to reset their passwords',
          'It adds defence in depth; the Argon2id parameters still have to be strong on their own',
        ],
      },
      {
        prompt: 'After the migration, logins become slower and memory spikes at peak. How do you respond?',
        difficulty: 'advanced',
        keyPoints: [
          'Measure verification time and memory per hash on production hardware',
          'Memory per hash times concurrent logins must fit the container limit',
          'Bound concurrent hashing and rate-limit the login endpoint',
          'Choose an equivalent OWASP option with less memory and more iterations rather than going below the minimum',
        ],
      },
    ],
    prerequisites: ['Password hashing', 'Salts and work factors'],
    versions: [],
    references: [
      {
        title: 'OWASP Password Storage Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Introduction; Peppering; Upgrading the Work Factor; Argon2id; bcrypt: Input Limits of bcrypt; Upgrading Legacy Hashes',
      },
      {
        title: 'RFC 9106: Argon2 Memory-Hard Function for Password Hashing and Proof-of-Work Applications',
        url: 'https://www.rfc-editor.org/rfc/rfc9106.html',
        kind: 'spec',
        locator: 'Section 1 (Argon2id must be supported); Section 3.1 (16-byte salt); Section 4 (recommended parameters)',
      },
    ],
    estimatedSeconds: 130,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the OWASP Password Storage Cheat Sheet and RFC 9106 (Argon2); findings applied and re-reviewed. No human expert review.',
      fingerprint: 'ada4b0ca42124a4f',
    },
  },
])
