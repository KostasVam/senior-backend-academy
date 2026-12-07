/** Concept registry: security and cryptography. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'security-principles',
    title: 'Security principles: CIA, least privilege and threat models',
    aliases: [
      'CIA triad',
      'confidentiality integrity availability',
      'least privilege',
      'threat modelling',
      'trust boundary',
      'STRIDE',
    ],
    domain: 'security',
    summary:
      'Security work starts from three goals (confidentiality, integrity, availability), limits damage by granting only the permissions a task needs (least privilege), and finds design flaws early by modelling what is built, where trust changes and what can go wrong (threat modelling).',
    modules: [
      { module: 'security', subtopic: 'application-attacks' },
      { module: 'security', subtopic: 'identity-access' },
    ],
    objectives: [
      {
        id: 'sp-cia',
        level: 1,
        text: 'Classify a failure or requirement as confidentiality, integrity or availability, and name a family of controls for each.',
        relevance: 'essential',
      },
      {
        id: 'sp-least-privilege',
        level: 2,
        text: 'Apply least privilege to a job, service or credential by comparing the permissions it holds with those it uses, and explain how this limits the blast radius of a compromise.',
        relevance: 'essential',
      },
      {
        id: 'sp-threat-model',
        level: 3,
        text: 'Threat-model a feature: describe components, data flows, assets and trust boundaries, ask what can go wrong at each boundary, and choose and check mitigations.',
        relevance: 'advanced',
      },
    ],
    related: ['authentication-and-authorization', 'secrets-management'],

    assessments: [
      { kind: 'question', id: 'security-crypto-009', objective: 'sp-cia', dimensions: ['recognition', 'application'] },
      {
        kind: 'question',
        id: 'security-identity-009',
        objective: 'sp-least-privilege',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'security-attacks-010',
        objective: 'sp-threat-model',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'security-attacks-009',
        objective: 'sp-threat-model',
        dimensions: ['application', 'communication', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'NIST Computer Security Resource Center Glossary: information security',
        url: 'https://csrc.nist.gov/glossary/term/information_security',
        kind: 'official',
        locator: 'Definition from NIST SP 800-66r2 (citing 44 U.S.C. 3542)',
      },
      {
        title: 'NIST Computer Security Resource Center Glossary: least privilege',
        url: 'https://csrc.nist.gov/glossary/term/least_privilege',
        kind: 'official',
      },
      {
        title: 'OWASP Threat Modeling Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: 'e5ae4338aaae1b94',
      checks: ['claims', 'references'],
      limitations:
        'Definitions read from the NIST glossary and 44 USC 3552, least privilege from OWASP Authorization, threat modelling from the OWASP cheat sheet. Not verified: FIPS 199, STRIDE-to-property mapping beyond OWASP. sp-threat-model is assessed by one recognition item and one open item whose rubric does not name trust boundaries.',
    },
  },
  {
    id: 'hashing-and-macs',
    title: 'Hashes, encryption, MACs and signatures: which tool for which job',
    aliases: [
      'cryptographic hash',
      'hash versus encryption',
      'HMAC',
      'message authentication code',
      'encoding versus encryption',
    ],
    domain: 'security',
    summary:
      'A cryptographic hash is a keyless one-way fingerprint, encryption is reversible with a key, and a MAC such as HMAC authenticates a message between parties that share a key. Encoding such as Base64 only changes representation and protects nothing.',
    modules: [{ module: 'security', subtopic: 'cryptography-secrets' }],
    objectives: [
      {
        id: 'hm-primitives',
        level: 1,
        text: 'Distinguish hashing, encryption, encoding, MACs and signatures by what each guarantees, whether it needs a key and whether it is reversible, and choose one for a stated requirement.',
        relevance: 'essential',
      },
      {
        id: 'hm-hmac',
        level: 2,
        text: 'Use an HMAC to authenticate a message between parties that share a key, bind a timestamp or nonce into the MAC, and explain why a MAC alone neither stops replay nor lets a third party verify without being able to forge.',
        relevance: 'expected',
      },
      {
        id: 'hm-properties',
        level: 2,
        text: 'Explain preimage, second preimage and collision resistance, say which one an application such as a signature needs, and why a non-cryptographic hash must not be used against an attacker.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['hash-function'],
    related: ['encryption-and-signatures', 'password-storage'],
    resources: [
      { kind: 'primer', id: 'security/cryptography-secrets' },
      { kind: 'primer', id: 'security/application-attacks' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'security-crypto-011',
        objective: 'hm-primitives',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'security-crypto-002',
        objective: 'hm-primitives',
        dimensions: ['recognition', 'application'],
      },
      { kind: 'question', id: 'security-attacks-006', objective: 'hm-hmac', dimensions: ['application', 'mechanism'] },
      {
        kind: 'question',
        id: 'security-crypto-013',
        objective: 'hm-properties',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'RFC 2104: HMAC: Keyed-Hashing for Message Authentication',
        url: 'https://www.rfc-editor.org/rfc/rfc2104',
        kind: 'spec',
      },
      {
        title: 'NIST SP 800-107 Rev. 1: Recommendation for Applications Using Approved Hash Algorithms',
        url: 'https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-107r1.pdf',
        kind: 'official',
        locator: 'Sections 3 and 4.2: hash function properties and their security strengths',
      },
      {
        title: 'RFC 4648: The Base16, Base32, and Base64 Data Encodings',
        url: 'https://www.rfc-editor.org/rfc/rfc4648',
        kind: 'spec',
        locator: 'Section 12, Security Considerations',
      },
      {
        title: 'OWASP Password Storage Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Background: hashing versus encryption',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '069bc089941f6583',
      limitations:
        'Earlier claims read against RFC 2104, RFC 4648 s12, OWASP. hm-properties read against NIST SP 800-107r1 s4.1, 4.2, 5.2 (L, L/2, truncation, signatures). Not verified: MD5 broken for collisions. hm-properties is assessed by one choice item; its non-cryptographic-hash clause is taught in the lesson only.',
    },
  },
  {
    id: 'password-storage',
    title: 'Password storage: slow salted hashes',
    aliases: ['password hashing', 'salt', 'work factor', 'Argon2id', 'bcrypt', 'pepper'],
    domain: 'security',
    summary:
      'Passwords are stored as the output of a deliberately slow one-way function with a unique random salt per password. The salt makes every stored hash unique; the work factor makes every guess expensive. Neither is secret, and the work factor is tuned against login latency and capacity.',
    modules: [{ module: 'security', subtopic: 'cryptography-secrets' }],
    objectives: [
      {
        id: 'ps-salt-cost',
        level: 1,
        text: 'Explain why passwords are hashed rather than encrypted or stored with a fast hash, and what a salt and a work factor each contribute against an attacker who holds the stolen table.',
        relevance: 'essential',
      },
      {
        id: 'ps-tune',
        level: 2,
        text: 'Tune the cost of password hashing against a login latency budget and estimate the CPU and memory it needs at peak login rate.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['hashing-and-macs'],
    related: ['secrets-management'],
    resources: [
      { kind: 'primer', id: 'security/cryptography-secrets' },
      { kind: 'flashcard', id: 'concept-security-salt-vs-work-factor' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'security-crypto-001',
        objective: 'ps-salt-cost',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'security-crypto-007', objective: 'ps-tune', dimensions: ['application'] },
    ],
    readings: [
      {
        title: 'OWASP Password Storage Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Salting, Peppering, Work factors',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: 'b1e799e711c1021d',
      checks: ['claims', 'references'],
      limitations:
        "Claims read against the OWASP Password Storage cheat sheet (hashing versus encryption, salt, work factor, rehash at login, Argon2id). Not verified: RFC 9106 parameters, bcrypt 72-byte limit. The primer does not teach capacity estimation (Little's law) that ps-tune assesses; no cryptographic parameters are stated.",
    },
  },
  {
    id: 'encryption-and-signatures',
    title: 'Symmetric and asymmetric cryptography, envelope encryption and nonces',
    aliases: [
      'symmetric encryption',
      'asymmetric encryption',
      'public key cryptography',
      'digital signature',
      'AES-GCM',
      'envelope encryption',
      'nonce reuse',
    ],
    domain: 'security',
    summary:
      'Symmetric encryption uses one shared key and suits bulk data; asymmetric cryptography uses a key pair for key exchange and digital signatures. Authenticated modes such as AES-GCM need a unique nonce per key, and envelope encryption protects data keys with a master key held in a KMS.',
    modules: [{ module: 'security', subtopic: 'cryptography-secrets' }],
    objectives: [
      {
        id: 'es-kinds',
        level: 1,
        text: 'Distinguish symmetric encryption, asymmetric encryption and digital signatures by their keys and typical roles, and choose between a signature and a shared-key MAC when there are many verifiers.',
        relevance: 'essential',
      },
      {
        id: 'es-envelope',
        level: 2,
        text: 'Describe envelope encryption with a KMS: data keys encrypt the data, a master key that never leaves the KMS wraps the data keys, and rotation re-wraps keys rather than re-encrypting data.',
        relevance: 'expected',
      },
      {
        id: 'es-nonce',
        level: 3,
        text: 'Explain what a repeated nonce under one key breaks in AES-GCM, and why a counter that restarts at zero in each process repeats nonces across restarts and replicas.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['hashing-and-macs'],
    related: ['tls-handshake', 'secrets-management'],
    resources: [{ kind: 'primer', id: 'security/cryptography-secrets' }],
    assessments: [
      {
        kind: 'question',
        id: 'security-crypto-010',
        objective: 'es-kinds',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'security-crypto-002',
        objective: 'es-kinds',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'security-crypto-006',
        objective: 'es-envelope',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'security-crypto-005', objective: 'es-nonce', dimensions: ['recognition', 'mechanism'] },
    ],
    readings: [
      {
        title: 'NIST Computer Security Resource Center Glossary: digital signature',
        url: 'https://csrc.nist.gov/glossary/term/digital_signature',
        kind: 'official',
      },
      {
        title: 'RFC 2104: HMAC: Keyed-Hashing for Message Authentication',
        url: 'https://www.rfc-editor.org/rfc/rfc2104',
        kind: 'spec',
        locator: 'Shared secret key between the parties',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: '2e063c2af04bc613',
      checks: ['claims', 'references'],
      limitations:
        'Signature and shared-key MAC claims read against the NIST glossary and RFC 2104; GCM nonce reuse against NIST SP 800-38D (text of Appendix A and section 8). Not verified: RSA/ECC details, KMS vendor docs. es-nonce rests on one expert item; no item tests designing nonce handling.',
    },
  },
  {
    id: 'authentication-and-authorization',
    title: 'Authentication versus authorization',
    aliases: ['authn authz', '401 versus 403', 'RBAC', 'ABAC', 'BOLA', 'IDOR', 'object-level authorization'],
    domain: 'security',
    summary:
      'Authentication establishes who the caller is; authorization decides what that caller may do. Authorization is enforced on the server for each request and each object, and models such as RBAC and ABAC fit different shapes of rule.',
    modules: [{ module: 'security', subtopic: 'identity-access' }],
    objectives: [
      {
        id: 'aa-distinguish',
        level: 1,
        text: 'Distinguish authentication (who the caller is) from authorization (what the caller may do) and classify a failure as one or the other, for example 401 for missing or invalid credentials and 403 for an authenticated caller who is refused.',
        relevance: 'essential',
      },
      {
        id: 'aa-object-level',
        level: 2,
        text: 'Find and fix a missing object-level authorization check, where an authenticated caller reads another user’s record by changing an identifier.',
        relevance: 'essential',
      },
      {
        id: 'aa-models',
        level: 2,
        text: 'Choose between role-based and attribute-based access control for a stated access rule, knowing that roles alone cannot express rules that depend on the resource.',
        relevance: 'expected',
      },
    ],
    related: ['security-principles'],
    resources: [
      { kind: 'primer', id: 'security/identity-access' },
      { kind: 'flashcard', id: 'concept-security-rbac-abac' },
      { kind: 'flashcard', id: 'concept-security-token-roles' },
    ],
    assessments: [
      { kind: 'question', id: 'security-identity-004', objective: 'aa-distinguish', dimensions: ['recognition'] },
      {
        kind: 'question',
        id: 'security-identity-005',
        objective: 'aa-object-level',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'security-identity-006',
        objective: 'aa-models',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'RFC 9110: HTTP Semantics',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Sections 15.5.2 (401 Unauthorized) and 15.5.4 (403 Forbidden)',
      },
      {
        title: 'OWASP Authorization Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: '485649f95933febb',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against RFC 9110 sections 15.5.2 and 15.5.4 and the OWASP Authorization cheat sheet. Not verified: NIST RBAC standard, RFC 6750. The primer and flashcards do not teach 401 versus 403, which security-identity-004 assesses, nor ReBAC or scopes, which security-identity-006 also uses.',
    },
  },
  {
    id: 'injection-and-input-validation',
    title: 'Injection and input validation',
    aliases: [
      'SQL injection',
      'XSS',
      'output encoding',
      'command injection',
      'path traversal',
      'allow-list validation',
    ],
    domain: 'security',
    summary:
      'Injection happens when untrusted data is interpreted as instructions by a query, page, shell or file system. The structural defences are parameterised queries, context-specific output encoding, avoiding the shell and confining paths; server-side allow-list validation supports them but does not replace them.',
    modules: [{ module: 'security', subtopic: 'application-attacks' }],
    objectives: [
      {
        id: 'iv-root',
        level: 1,
        text: 'Explain that injection means data interpreted as instructions, and why escaping once on input is not safe for every output context.',
        relevance: 'essential',
      },
      {
        id: 'iv-parameterize',
        level: 2,
        text: 'Spot the place where SQL is still built from user input in code that uses bind parameters, such as a sort column, and fix it with an allow-list.',
        relevance: 'essential',
      },
      {
        id: 'iv-validate',
        level: 2,
        text: 'Validate input on the server against an allow-list of expected values and shapes, and confine untrusted file names to a base directory.',
        relevance: 'expected',
      },
    ],
    related: ['security-principles'],
    resources: [{ kind: 'primer', id: 'security/application-attacks' }],
    assessments: [
      { kind: 'question', id: 'security-attacks-004', objective: 'iv-root', dimensions: ['recognition'] },
      {
        kind: 'question',
        id: 'security-attacks-001',
        objective: 'iv-parameterize',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'security-attacks-008',
        objective: 'iv-validate',
        dimensions: ['mechanism', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'OWASP Input Validation Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'OWASP Query Parameterization Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'OWASP Cross Site Scripting Prevention Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'OWASP OS Command Injection Defense Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Python',
        range: '3.11',
        note: 'posixpath.join discards earlier components when a later one is absolute; it does not normalise or check containment.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: '576c021cc1bae348',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against OWASP Input Validation, XSS Prevention, OS Command Injection and Query Parameterization cheat sheets; path joining run in Python 3.11 (posixpath). Not verified: Java Path.resolve behaviour. Path traversal is taught by the lesson only; iv-validate allow-list part is not assessed by any item.',
    },
  },
  {
    id: 'secrets-management',
    title: 'Secrets management',
    aliases: ['secret rotation', 'API keys', 'vault', 'leaked credentials', 'secret sprawl'],
    domain: 'security',
    summary:
      'Secrets (keys, passwords, tokens) are stored centrally with access control and audit, delivered to the workload that needs them, never placed in source control or images, and rotated routinely and at once after suspected exposure.',
    modules: [{ module: 'security', subtopic: 'cryptography-secrets' }],
    objectives: [
      {
        id: 'sm-handle',
        level: 2,
        text: 'Choose how a service stores, receives and rotates a secret, avoiding source control, image layers and shared documents.',
        relevance: 'essential',
      },
      {
        id: 'sm-incident',
        level: 3,
        text: 'Respond to a leaked secret: assume compromise, rotate and revoke without downtime, check for misuse and change the process that allowed the leak.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['security-principles'],
    related: ['password-storage', 'encryption-and-signatures'],
    resources: [{ kind: 'primer', id: 'security/cryptography-secrets' }],
    assessments: [
      {
        kind: 'question',
        id: 'security-crypto-012',
        objective: 'sm-handle',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'security-crypto-003',
        objective: 'sm-incident',
        dimensions: ['application', 'communication', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'OWASP Secrets Management Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: 'a72ac24fe0227bfd',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against the OWASP Secrets Management cheat sheet (centralisation, rotation, revoke on exposure, no secrets in images or Git history, dynamic secrets). Not verified: Kubernetes specifics. The primer does not teach zero-downtime rotation, checking for misuse or fixing the process, which sm-incident requires.',
    },
  },
])
