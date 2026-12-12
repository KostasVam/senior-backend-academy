/**
 * Foundations checklist: security.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('security', [
  {
    id: 'threat-models',
    title: 'Threat models',
    audit: {
      coverage: 'advanced-only',
      found: [{ kind: 'question', id: 'security-attacks-009' }],
      note: 'Threat modelling appears only in one expert upload-pipeline item; no item on attackers, assets or trust boundaries.',
    },
    concepts: ['security-principles'],
  },
  {
    id: 'confidentiality-integrity-availability',
    title: 'Confidentiality, integrity and availability',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-crypto-002' },
        { kind: 'question', id: 'security-crypto-007' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
      ],
      note: 'Matching requirements to mechanisms touches confidentiality and integrity, and Argon2 DoS touches availability; the triad is never named or assessed.',
    },
    concepts: ['security-principles'],
  },
  {
    id: 'authentication-and-authorization',
    title: 'Authentication and authorization',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'security-identity-004' },
        { kind: 'question', id: 'security-identity-006' },
        { kind: 'question', id: 'security-identity-005' },
        { kind: 'question', id: 'security-identity-008' },
        { kind: 'primer', id: 'security/identity-access' },
        { kind: 'flashcard', id: 'concept-security-rbac-abac' },
        { kind: 'flashcard', id: 'concept-security-token-roles' },
      ],
      note: 'The distinction, 401 versus 403 and common authorization failures are covered.',
    },
    concepts: ['authentication-and-authorization'],
  },
  {
    id: 'hash-functions',
    title: 'Hash functions',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-crypto-001' },
        { kind: 'question', id: 'security-crypto-002' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
      ],
      note: 'Hashing appears in password storage and HMAC items; collision resistance, preimage resistance and hash versus encryption are not assessed.',
    },
    concepts: ['hashing-and-macs'],
  },
  {
    id: 'password-hashing',
    title: 'Password hashing',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'security-crypto-001' },
        { kind: 'question', id: 'security-crypto-007' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
        { kind: 'flashcard', id: 'concept-security-salt-vs-work-factor' },
      ],
      note: 'Salted fast hash versus Argon2id and its CPU cost are covered.',
    },
    concepts: ['password-storage'],
  },
  {
    id: 'salts',
    title: 'Salts',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'security-crypto-001' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
        { kind: 'flashcard', id: 'concept-security-salt-vs-work-factor' },
      ],
      note: 'Salt purpose versus work factor is covered in one question and a flashcard.',
    },
    concepts: ['password-storage'],
  },
  {
    id: 'symmetric-encryption',
    title: 'Symmetric encryption',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-crypto-006' },
        { kind: 'question', id: 'security-crypto-005' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
      ],
      note: 'Envelope encryption (foundational) and AES-GCM nonce reuse (expert) are covered; block cipher modes and key sizes are not.',
    },
    concepts: ['encryption-and-signatures'],
  },
  {
    id: 'asymmetric-encryption',
    title: 'Asymmetric encryption',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-crypto-002' },
        { kind: 'question', id: 'security-identity-002' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
      ],
      note: 'Key pairs appear in matching and JWT signature items; no item on RSA/ECC encryption or key exchange.',
    },
    concepts: ['encryption-and-signatures'],
  },
  {
    id: 'digital-signatures',
    title: 'Digital signatures',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-crypto-002' },
        { kind: 'question', id: 'security-identity-002' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
        { kind: 'primer', id: 'security/identity-access' },
      ],
      note: 'Signatures versus MACs and JWT verification are covered at intermediate-advanced; signing and verification steps are not assessed directly.',
    },
    concepts: ['encryption-and-signatures'],
  },
  {
    id: 'message-authentication-codes',
    title: 'Message authentication codes',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'security-attacks-006' },
        { kind: 'question', id: 'security-crypto-002' },
        { kind: 'question', id: 'security-crypto-008' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
        { kind: 'primer', id: 'security/application-attacks' },
      ],
      note: 'HMAC for webhooks, replay protection and TOTP are covered.',
    },
    concepts: ['hashing-and-macs'],
  },
  {
    id: 'certificates',
    title: 'Certificates',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-001' },
        { kind: 'question', id: 'security-crypto-002' },
        { kind: 'question', id: 'security-identity-007' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
      ],
      note: 'Certificates appear within TLS and mTLS items; chain validation, CAs and expiry handling are not assessed.',
    },
    concepts: ['tls-handshake'],
  },
  {
    id: 'tls-fundamentals',
    title: 'TLS fundamentals',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-transport-001' },
        { kind: 'question', id: 'security-crypto-002' },
        { kind: 'question', id: 'security-identity-007' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
      ],
      note: 'Handshake and forward secrecy at advanced level; no basic item on TLS guarantees.',
    },
    concepts: ['tls-handshake'],
  },
  {
    id: 'input-validation',
    title: 'Input validation',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'security-attacks-008' },
        { kind: 'question', id: 'security-attacks-004' },
        { kind: 'question', id: 'security-attacks-001' },
        { kind: 'primer', id: 'security/application-attacks' },
      ],
      note: 'Path traversal, output encoding and allow-listing are covered.',
    },
    concepts: ['injection-and-input-validation'],
  },
  {
    id: 'injection-vulnerabilities',
    title: 'Injection vulnerabilities',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-web-040' },
        { kind: 'question', id: 'security-attacks-004' },
        { kind: 'question', id: 'security-attacks-001' },
        { kind: 'question', id: 'security-attacks-008' },
        { kind: 'primer', id: 'security/application-attacks' },
      ],
      note: 'SQL injection (review and ORDER BY allow-list), XSS and path traversal are covered; command injection is not.',
    },
    concepts: ['injection-and-input-validation'],
  },
  {
    id: 'least-privilege',
    title: 'Least privilege',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'security-crypto-003' },
        { kind: 'question', id: 'security-attacks-009' },
        { kind: 'question', id: 'infra-delivery-007' },
        { kind: 'primer', id: 'security/application-attacks' },
      ],
      note: 'Least privilege is assumed in advanced secret and pipeline items; no basic item.',
    },
    concepts: ['security-principles'],
  },
  {
    id: 'secret-management',
    title: 'Secret management',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-crypto-003' },
        { kind: 'question', id: 'security-crypto-006' },
        { kind: 'question', id: 'infra-delivery-007' },
        { kind: 'question', id: 'spring-web-040' },
        { kind: 'primer', id: 'security/cryptography-secrets' },
      ],
      note: 'Leaked credentials, KMS and CI secrets are covered; rotation and vault-style storage lack a foundational item.',
    },
    concepts: ['secrets-management'],
  },
  {
    id: 'request-forgery-and-cross-origin',
    title: 'SSRF, CSRF, CORS and replay',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-attacks-002' },
        { kind: 'question', id: 'security-attacks-003' },
        { kind: 'question', id: 'security-attacks-005' },
        { kind: 'question', id: 'security-attacks-006' },
        { kind: 'primer', id: 'security/application-attacks' },
      ],
      note: 'Recorded in Part 7D: the primer listed SSRF, CSRF, CORS and replay in bullets and four items assessed them by recognition or completion; no concept or lesson taught them.',
    },
    concepts: ['request-forgery-and-replay'],
  },
  {
    id: 'software-supply-chain',
    title: 'Software supply chain',
    audit: {
      coverage: 'advanced-only',
      found: [{ kind: 'question', id: 'infra-delivery-007' }],
      note: 'Recorded in Part 7D: pinned CI actions appeared in one infrastructure item; nothing taught lockfiles, SBOMs, provenance or advisory triage.',
    },
    concepts: ['software-supply-chain'],
  },
  {
    id: 'privacy-by-design',
    title: 'Privacy by design',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Recorded in Part 7D: only a logging bullet about personal data existed; nothing taught minimisation, retention, deletion across copies or who can read data.',
    },
    concepts: ['privacy-by-design'],
  },
])
