/**
 * Foundations checklist: web-backend.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('web-backend', [
  {
    id: 'client-server-architecture',
    title: 'Client-server architecture',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-api-004' },
        { kind: 'question', id: 'sysdesign-modeling-002' },
        { kind: 'primer', id: 'networking-api/api-styles-evolution' },
        { kind: 'flashcard', id: 'concept-sysdesign-sync-vs-async' },
      ],
      note: 'Interaction patterns between clients and servers are assessed; no item on the basic client/server/stateless-server model.',
    },
    concepts: ['request-lifecycle'],
  },
  {
    id: 'request-response-lifecycle',
    title: 'Request-response lifecycle',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'spring-web-001' },
        { kind: 'question', id: 'python-web-005' },
        { kind: 'question', id: 'networking-transport-005' },
        { kind: 'primer', id: 'spring-hibernate/web-cloud' },
        { kind: 'primer', id: 'networking-api/transport-protocols' },
        { kind: 'flashcard', id: 'concept-spring-filter-interceptor-aop' },
      ],
      note: 'The Spring request path and the network path to a request are covered; framework-neutral lifecycle is thin.',
    },
    concepts: ['request-lifecycle', 'server-thread-pool'],
  },
  {
    id: 'http-methods',
    title: 'HTTP methods',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-http-002' },
        { kind: 'question', id: 'networking-http-003' },
        { kind: 'primer', id: 'networking-api/http-semantics' },
        { kind: 'flashcard', id: 'concept-networking-put-vs-patch' },
      ],
      note: 'Safe/idempotent methods, PUT versus PATCH and retrying POST are covered.',
    },
    concepts: ['http-semantics'],
  },
  {
    id: 'http-status-codes',
    title: 'HTTP status codes',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-http-001' },
        { kind: 'question', id: 'networking-http-008' },
        { kind: 'question', id: 'security-identity-004' },
        { kind: 'primer', id: 'networking-api/http-semantics' },
      ],
      note: 'Choosing codes for API outcomes, 401 versus 403 and migrating from 200-on-error are covered.',
    },
    concepts: ['http-semantics'],
  },
  {
    id: 'rest',
    title: 'REST',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'networking-api-003' },
        { kind: 'question', id: 'networking-http-001' },
        { kind: 'question', id: 'networking-http-008' },
        { kind: 'question', id: 'networking-api-001' },
        { kind: 'primer', id: 'networking-api/api-styles-evolution' },
        { kind: 'primer', id: 'networking-api/http-semantics' },
      ],
      note: 'REST appears in comparisons and status-code items; resource modelling, URI design and HATEOAS are not directly assessed.',
    },
    concepts: ['rest-resource-design', 'http-semantics'],
  },
  {
    id: 'serialization',
    title: 'Serialization',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'networking-api-002' },
        { kind: 'question', id: 'security-attacks-007' },
        { kind: 'primer', id: 'networking-api/api-styles-evolution' },
      ],
      note: 'Schema evolution and unsafe deserialization appear at advanced level; no basic item on serialization formats or trade-offs.',
    },
    concepts: ['json-and-serialization', 'api-contracts-and-errors'],
  },
  {
    id: 'json',
    title: 'JSON',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'networking-api-002' },
        { kind: 'primer', id: 'networking-api/api-styles-evolution' },
      ],
      note: 'JSON is assumed as the wire format in compatibility items; nothing assesses JSON types, numbers or null handling.',
    },
    concepts: ['json-and-serialization'],
  },
  {
    id: 'api-contracts',
    title: 'API contracts',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'testing-integration-007' },
        { kind: 'question', id: 'networking-api-002' },
        { kind: 'question', id: 'testing-integration-003' },
        { kind: 'question', id: 'networking-http-008' },
        { kind: 'primer', id: 'networking-api/api-styles-evolution' },
        { kind: 'primer', id: 'testing/integration-contracts' },
      ],
      note: 'Compatible changes and consumer-driven contracts are covered; OpenAPI-style specifications and error contracts are not.',
    },
    concepts: ['api-contracts-and-errors'],
  },
  {
    id: 'cookies',
    title: 'Cookies',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-identity-008' },
        { kind: 'question', id: 'security-attacks-005' },
        { kind: 'question', id: 'security-attacks-002' },
        { kind: 'primer', id: 'security/identity-access' },
        { kind: 'primer', id: 'security/application-attacks' },
      ],
      note: 'Session cookies, SameSite and CSRF are covered; cookie attributes (Secure, HttpOnly, Domain, Path, expiry) as a topic are not.',
    },
    concepts: ['http-cookies'],
  },
  {
    id: 'sessions',
    title: 'Sessions',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'security-identity-008' },
        { kind: 'question', id: 'redis-locks-006' },
        { kind: 'question', id: 'security-identity-003' },
        { kind: 'primer', id: 'security/identity-access' },
        { kind: 'primer', id: 'redis-caching/locks-limits-idempotency' },
      ],
      note: 'Session fixation, distributed session stores and session versus token trade-offs are covered.',
    },
    concepts: ['http-sessions'],
  },
  {
    id: 'authentication',
    title: 'Authentication',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'security-identity-004' },
        { kind: 'question', id: 'security-identity-001' },
        { kind: 'question', id: 'security-identity-002' },
        { kind: 'question', id: 'security-identity-008' },
        { kind: 'primer', id: 'security/identity-access' },
        { kind: 'flashcard', id: 'concept-security-token-roles' },
        { kind: 'flashcard', id: 'concept-security-pkce' },
      ],
      note: 'Sessions, JWT, OAuth2/PKCE and service identity are covered; passwords and login flows are mostly in crypto items.',
    },
    concepts: ['authentication-and-authorization', 'http-sessions', 'password-storage'],
  },
  {
    id: 'authorization',
    title: 'Authorization',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'security-identity-004' },
        { kind: 'question', id: 'security-identity-006' },
        { kind: 'question', id: 'security-identity-005' },
        { kind: 'question', id: 'spring-web-006' },
        { kind: 'primer', id: 'security/identity-access' },
        { kind: 'flashcard', id: 'concept-security-rbac-abac' },
      ],
      note: 'RBAC/ABAC, object-level authorization and URL-level rules are covered.',
    },
    concepts: ['authentication-and-authorization'],
  },
  {
    id: 'pagination',
    title: 'Pagination',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'networking-api-001' },
        { kind: 'primer', id: 'networking-api/api-styles-evolution' },
        { kind: 'exercise', id: 'exercise-sql-keyset-page' },
      ],
      note: 'Offset versus cursor pagination and a keyset exercise exist; only one question.',
    },
    concepts: ['api-pagination'],
  },
  {
    id: 'validation',
    title: 'Validation',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'security-attacks-008' },
        { kind: 'question', id: 'patterns-behavioral-005' },
        { kind: 'question', id: 'patterns-creational-003' },
        { kind: 'primer', id: 'security/application-attacks' },
      ],
      note: 'Input validation for security and validation chains appear; request body validation, constraint annotations and 400/422 responses are not assessed.',
    },
    concepts: ['request-validation', 'injection-and-input-validation'],
  },
  {
    id: 'error-handling',
    title: 'Error handling',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-contracts-009' },
        { kind: 'question', id: 'java-contracts-006' },
        { kind: 'question', id: 'python-functions-006' },
        { kind: 'question', id: 'networking-http-008' },
        { kind: 'primer', id: 'networking-api/http-semantics' },
      ],
      note: 'Exception design, translation and API error responses (problem details) are covered.',
    },
    concepts: ['api-contracts-and-errors'],
  },
  {
    id: 'application-configuration',
    title: 'Application configuration',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'infra-kubernetes-005' },
        { kind: 'question', id: 'spring-container-005' },
        { kind: 'question', id: 'security-crypto-003' },
        { kind: 'primer', id: 'infrastructure/kubernetes' },
      ],
      note: 'ConfigMaps, auto-configuration and secrets in config appear; environment-specific profiles and twelve-factor config are not assessed.',
    },
    concepts: ['application-configuration'],
  },
  {
    id: 'logging',
    title: 'Logging',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'sre-observability-003' },
        { kind: 'question', id: 'sre-observability-005' },
        { kind: 'question', id: 'sre-observability-006' },
        { kind: 'question', id: 'java-contracts-009' },
        { kind: 'primer', id: 'sre/observability' },
      ],
      note: 'Signals, correlation ids and MDC, and PII in logs are covered in passing; log levels, structured logging and log design are not assessed directly.',
    },
    concepts: ['application-logging'],
  },
])
