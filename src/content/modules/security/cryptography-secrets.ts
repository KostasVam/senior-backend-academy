import { defineQuestions } from '@/content/define'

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
])
