import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-enterprise-identity-platform',
  title: 'Enterprise identity platform for a group of companies',
  summary:
    'Give 17,000 people and 2,000 workloads in nine subsidiaries one trusted way to prove who they are: federation, tokens with audiences and lifetimes, key rotation, fast termination, and a degraded mode when the provider is down.',
  difficulty: 'expert',
  tags: ['identity', 'oauth', 'openid-connect', 'jwt', 'federation', 'workload-identity', 'security'],
  relatedModules: ['security', 'system-design', 'networking-api', 'architecture-ddd'],
  estimatedMinutes: 90,
  sections: {
    problem: {
      brief:
        "Halvard Engineering Group, a fictional industrial group, has 14,000 employees and 3,000 contractors in nine subsidiaries, each with its own directory and its own way of signing in. About 220 internal applications exist: some sign users in with their own passwords, some with a subsidiary's directory, a few with nothing at all on the internal network. About 2,000 services and jobs call each other with shared API keys that never expire. Last year a contractor kept access to a design system for five weeks after leaving, and an API key from a decommissioned server was used to download drawings.\n\nDesign the group's identity platform: how people and workloads prove who they are, how applications learn what they may do, and how access ends when it should.",
      prompts: [],
      reference:
        "This is not a scale problem: a few logins a second at peak. It is a problem of **trust boundaries and lifecycles**. Every application and service must trust one well-defined issuer, tokens must be usable only by whom and where they were meant for, and every identity, human or workload, must have an owner and an end. The decisions that matter are what to run versus buy, how subsidiaries' directories are federated, which tokens exist with which audiences and lifetimes, where authorization decisions are made, how keys rotate without outages, how access is removed in minutes, and what still works when the identity provider does not.",
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm before designing, and say what you leave out.',
      prompts: [
        'Which kinds of identity exist, and who creates and ends each?',
        'What does an application need from the platform, and what does it decide itself?',
      ],
      reference:
        "- **Workforce sign-in** to web, mobile and command-line applications with single sign-on and multi-factor authentication, using each person's home subsidiary directory as the source of who they are.\n- **Lifecycle:** joiners get access on their first day, movers lose access tied to their old role, leavers lose all access within minutes; contractors have an end date.\n- **Applications** receive verified identity and coarse attributes (subsidiary, department, groups) and make their own fine-grained authorization decisions.\n- **Workload identity:** services and jobs get short-lived credentials instead of shared keys, and a service calling another on behalf of a user can say so.\n- **Administration and audit:** who granted what, who signed in where, and an access review every quarter for sensitive applications.\n- **Account recovery:** lost factors and locked accounts, without making the help desk the weakest link.\n\nOut of scope unless asked: customer identity for the group's products, physical access badges, privileged access management for servers beyond what applications need.",
      rubric: [
        {
          id: 'human-and-workload',
          text: 'Covers both human and workload identities',
          weight: 2,
          level: 'must',
        },
        {
          id: 'lifecycle',
          text: 'Covers joiners, movers and leavers with time bounds',
          weight: 3,
          level: 'must',
        },
        {
          id: 'app-authz',
          text: 'Separates what the platform asserts from what applications decide',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'recovery',
          text: 'Includes account recovery as a requirement with its own risk',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements with numbers where you can, and rank them.',
      prompts: [
        'How fast must access end for a leaver?',
        'What must keep working if the identity provider is unavailable?',
      ],
      reference:
        "- **Termination:** a leaver's ability to sign in ends within 5 minutes of the HR record, and their access to any application within 15 minutes, including applications with their own sessions.\n- **Containment:** a stolen token is useful only to the audience it was issued for and only for its lifetime; no long-lived shared secrets for workloads.\n- **Availability:** sign-in available 99.9% a month. If the identity provider is unavailable, application sessions already established keep working for at least an hour (their own pages; calls they make to APIs with the user's access token stop when that token expires, within 8 minutes); calls between services keep working for the remaining token lifetime, up to 15 minutes, and then fail closed rather than run on extended tokens.\n- **Latency:** sign-in under 2 seconds excluding the user's second factor; token validation in a service under 1 millisecond, without a network call.\n- **Auditability:** every sign-in, token issuance for sensitive scopes and administrative change is logged and kept for a year.\n- **Assurance:** phishing-resistant multi-factor authentication for administrators and for applications holding engineering drawings.\n\nRanking: termination and containment first, then availability of what is already signed in, then the rest.",
      rubric: [
        {
          id: 'termination',
          text: 'States how quickly access ends, including in applications with their own sessions',
          weight: 3,
          level: 'must',
        },
        {
          id: 'containment',
          text: 'Requires tokens bound to an audience and a short lifetime, and no long-lived shared secrets',
          weight: 2,
          level: 'must',
        },
        {
          id: 'degraded',
          text: 'States what must keep working without the identity provider',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'assurance',
          text: 'Ties stronger authentication to the sensitivity of what it protects',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    workload: {
      brief:
        'Assume 17,000 workforce accounts, 70% of whom sign in during the busiest morning hour, about 6 applications per person per day, 2,000 workload instances calling each other about 4,000 times a second at peak, each mostly calling one downstream audience, and about 300 joiners, movers and leavers a week.',
      prompts: ['Where does load on the identity provider come from?', 'Which load is avoidable?'],
      reference:
        'Human sign-in is a few per second at the morning peak; with single sign-on, the second and later applications of the day need no password and little work from the provider. Workloads are the larger source of requests, but only if they fetch a new token per call: with tokens cached until shortly before they expire, 2,000 workloads need about 3 token requests a second. The load that matters is **avoidable load**: tokens fetched per call, signing keys fetched per request, and introspection calls on every request. The lifecycle volume, 300 changes a week, is small, but each one must reach every application.',
      rubric: [
        {
          id: 'small',
          text: 'Recognises that human sign-in volume is small',
          weight: 1,
          level: 'must',
        },
        {
          id: 'avoidable',
          text: 'Identifies per-call token fetches and per-request key or introspection calls as avoidable load',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    capacity: {
      brief:
        'Estimate peak sign-ins, token requests from workloads with and without caching, and the load of key-set refreshes. Work through the steps below.',
      prompts: ['Which number would change the design if it were wrong?'],
      reference:
        'About 3.3 sign-ins a second at the morning peak and about 2.8 token requests a second from cached workloads are easy for any identity provider, managed or self-hosted. Without caching, the same workloads would ask for 4,000 tokens a second, about 1,440 times as many, which is the difference between a quiet provider and one that rate-limits the whole group. Key-set refreshes add about 3.3 requests a second. A rotation that signs with a key not yet in the caches sends all 2,000 to refetch at once; publishing ahead avoids that, and the per-workload rate limit bounds refetches caused by forged `kid` values. These figures assume each workload instance mostly calls one downstream audience; every further audience needs its own cached token, and tokens exchanged on behalf of users add requests per user and audience.',
      rubric: [
        {
          id: 'cache-tokens',
          text: 'Quantified the effect of caching workload tokens',
          weight: 2,
          level: 'must',
        },
        {
          id: 'refresh-burst',
          text: 'Noticed the burst of key-set fetches on rotation',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief: 'Define the protocols and the token contract between the platform, applications and services.',
      prompts: [
        'Which grant does each kind of client use?',
        'What does an access token contain, and who may accept it?',
      ],
      reference:
        "**Protocols:** OpenID Connect on OAuth 2.0 for applications; SAML only for bought applications that support nothing else.\n\n- **Web applications with a backend:** authorization code flow with PKCE; the backend authenticates to the token endpoint with `private_key_jwt` or mutual TLS rather than a shared secret.\n- **Single-page and mobile applications:** authorization code flow with PKCE as public clients; refresh tokens rotated on every use or sender-constrained with DPoP (RFC 9449), with idle and absolute lifetimes (for example 8 hours idle, 7 days absolute); presenting a used refresh token revokes the token family and the session. Single-page applications that touch drawings use a backend-for-frontend, so tokens never reach the browser. The implicit flow and the resource owner password grant are not offered (RFC 9700).\n- **Command-line tools** on machines with a browser use the authorization code flow with PKCE and a loopback redirect (RFC 8252). The device grant is allowed only for allow-listed headless or input-constrained clients, because it can be phished remotely; the provider shows the device and asks the user to confirm it.\n- **Workloads:** client credentials, authenticated with a workload identity issued by the platform (a short-lived certificate or a signed token from the runtime), never a stored secret where the runtime can provide one. The runtime token's audience is the provider, which trusts each cluster's issuer only for that cluster's subjects and maps each subject to exactly one client (a deployment policy; RFC 7523 defines the assertion format); not every workforce provider supports this, so it is checked in the pilot.\n- **On behalf of a user:** token exchange (RFC 8693), producing a token for the downstream audience that names both the user and the calling service (`act`); a policy limits which audiences each service may exchange for.\n\n**Access tokens** are JWTs in the RFC 9068 profile (`typ: at+jwt`) with `iss`, `aud` (one resource server), `sub`, `exp` (8 minutes for users, 15 for workloads), `iat`, `jti`, `client_id`, scopes, and coarse group claims. **ID tokens** are for the client that requested them and are never accepted by an API. Resource servers validate locally with the key set from the issuer's `jwks_uri`, cached, and refetched on an unknown `kid` at most once every 30 seconds.",
      rubric: [
        {
          id: 'grants',
          text: 'Chooses a grant per client type and excludes implicit and password grants',
          weight: 3,
          level: 'must',
        },
        {
          id: 'audience',
          text: 'Binds access tokens to an audience and keeps ID tokens away from APIs',
          weight: 3,
          level: 'must',
        },
        {
          id: 'workload',
          text: 'Gives workloads short-lived credentials without stored secrets where possible',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'delegation',
          text: 'Handles calls on behalf of a user explicitly, for example with token exchange',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    dataModel: {
      brief: 'Define the identities, groups, clients and grants the platform holds, and what applications hold.',
      prompts: ['Where does the source of truth for a person live?', 'Where are fine-grained permissions stored?'],
      reference:
        "- **People** are sourced from the HR system (employment, end date, manager) and from each subsidiary directory (account, groups). The platform links them by employee number; the link from a federated account to a person is made at provisioning and stored as (issuer, subject), never taken from a claim at sign-in; a person has one identity across the group, with the subsidiary as an attribute.\n- **Contractors** have a sponsor and an end date; without a renewed end date their account is disabled.\n- **Groups** for coarse roles (department, site, project), each with an owner who reviews membership.\n- **Clients** (applications and workloads) are registered with an owner, redirect URIs (exact match), allowed grants, allowed scopes and audiences.\n- **Workload identities** are bound to a deployment (cluster, namespace, service account), not to a person.\n- **Sessions and refresh tokens** are held by the provider so they can be revoked.\n\n**Applications** hold their own fine-grained permissions (who may approve a drawing for which project), keyed by the provider's immutable user id (not a pairwise `sub`, and not an e-mail address, which can change or be reused).",
      rubric: [
        {
          id: 'one-identity',
          text: 'Gives each person one identity linked to HR as the source of lifecycle',
          weight: 2,
          level: 'must',
        },
        {
          id: 'owners',
          text: 'Gives every client, group and contractor an owner or sponsor',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'stable-subject',
          text: 'Keys application permissions by a stable subject, not by e-mail',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: where people and workloads authenticate, how subsidiary directories connect, how applications and services validate tokens, and where lifecycle events flow.',
      prompts: [
        'Which components must be reachable for a request to an already signed-in application to succeed?',
        "How does a leaver's HR record reach every application?",
      ],
      reference:
        "**A central identity provider as a broker, bought as a managed service, with authorization decisions in the applications.**\n\n- **Identity provider:** a managed workforce identity service, configured as the single issuer for the group. It federates each subsidiary's directory (OIDC or SAML) for authentication, enforces multi-factor policy, and issues tokens.\n- **Provisioning:** an HR connector creates, changes and disables accounts from HR events; the provider pushes users and groups to applications that need them with SCIM, including deactivation.\n- **Applications** sign users in through the provider, keep their own sessions of a few hours, decoupled from the access token lifetime, and re-check with the provider when the session ends. Every application ends sessions within the termination target: by back-channel logout, by ending sessions on SCIM deactivation (only where the provider pushes deactivation within minutes, measured per application), or by re-checking with the provider at least every 8 minutes, with back-channel logout always paired with one of the others because its delivery is not guaranteed; those that can do none are listed as exceptions.\n- **Services** validate access tokens locally with a cached key set; none calls the provider on each request.\n- **Workload identity:** the runtime issues each workload a short-lived identity, which it exchanges for access tokens at the provider.\n- **Audit:** the provider's logs and applications' authorization logs flow to the security monitoring system.\n\nRunning the provider ourselves would give more control and remove an external dependency, at the cost of operating a security-critical system around the clock; a managed provider is the default for a group without a dedicated identity team. Applications own fine-grained authorization because only they know their resources.",
      rubric: [
        {
          id: 'single-issuer',
          text: 'Makes one issuer trusted by every application and service',
          weight: 3,
          level: 'must',
        },
        {
          id: 'federation',
          text: 'Federates subsidiary directories rather than replacing them on day one',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'provisioning',
          text: 'Drives lifecycle from HR through provisioning and deprovisioning to applications',
          weight: 2,
          level: 'must',
        },
        {
          id: 'local-validation',
          text: 'Validates tokens locally in services, without a call to the provider per request',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    technology: {
      brief: 'Choose technologies and justify each against an alternative.',
      prompts: ['Managed or self-hosted provider?', 'What issues workload identities?'],
      reference:
        "- **Managed workforce identity provider:** mature federation, multi-factor and provisioning features, and an operator who runs it around the clock. A **self-hosted** open-source provider (Keycloak, for example) avoids per-user fees and keeps data in-house, but the group would have to run, patch, scale and secure it, which is hard to justify without an identity team.\n- **Phishing-resistant authenticators** (FIDO2 security keys or platform passkeys) for administrators and drawing systems; an authenticator app for others.\n- **Workload identity:** the platform's orchestrator issues service account tokens or SPIFFE-style certificates; the provider accepts them as client authentication where it supports workload identity federation, which the pilot confirms.\n- **Libraries, not hand-written validation:** each language uses a maintained OIDC or JWT library configured with the issuer, audience and allowed algorithms.\n- **Policy engine** (optional) for applications with complex rules, so authorization logic is testable and reviewed.",
      rubric: [
        {
          id: 'buy-vs-run',
          text: 'Weighs a managed provider against running one by operational capacity and risk',
          weight: 2,
          level: 'must',
        },
        {
          id: 'phishing-resistant',
          text: 'Uses phishing-resistant factors where the risk is highest',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'libraries',
          text: 'Uses maintained libraries configured for issuer, audience and algorithms',
          weight: 2,
          level: 'must',
        },
      ],
    },
    scaling: {
      brief: 'Explain how the platform copes with growth: more applications, more workloads, an acquired company.',
      prompts: ['What grows with the number of applications?', 'How is a newly acquired subsidiary added?'],
      reference:
        "Load grows slowly and is dominated by workloads; token caching keeps it proportional to the number of workloads, not to their traffic. What grows with the number of applications is **administration**: client registrations, scopes, owners, access reviews. Self-service registration with templates and mandatory owners keeps it manageable. An acquired company is added as another federated directory first, so its people can sign in on day one, and is migrated into the group's directory later, if ever.",
      rubric: [
        {
          id: 'admin-scales',
          text: 'Recognises administration, not traffic, as what grows',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'acquisition',
          text: 'Adds a new subsidiary by federation first',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    consistency: {
      brief: 'State how quickly changes to identities and permissions take effect, and what can be stale.',
      prompts: [
        'How long can a disabled user keep acting?',
        'How long can a revoked key or a removed group still be honoured?',
      ],
      reference:
        "Tokens are **self-contained**, so a change takes effect when the next token is issued, not at once:\n\n- A disabled user can no longer sign in or refresh, but an access token already issued remains valid until it expires: up to 8 minutes, so that up to 5 minutes to disable, plus the token lifetime, plus a clock-skew leeway of at most 1 minute stays under 15.\n- Every application meets the 15-minute target in one of three ways: it honours back-channel logout, its SCIM deactivation also ends live sessions (only where the provider pushes deactivation within minutes, measured per application; otherwise paired with a re-check), or it re-checks with the provider at least every 8 minutes. Back-channel logout has no delivery guarantee, so it is paired with one of the others. Applications that can do none of these, often bought SAML applications, are listed as exceptions with their real window.\n- Tokens obtained by token exchange expire no later than the token they were exchanged from, and the provider refuses exchange for disabled users.\n- A removed group membership appears in tokens issued after the change; existing tokens carry the old groups until they expire.\n- For the few operations where 8 minutes is too long (approving a payment of a supplier, releasing a drawing for manufacture), the application checks the current state with the provider or its own records at that moment.\n- Key sets are cached; a newly published key should be in verifiers' caches before it is used, and a retired key stays until every token it signed has expired, plus skew.",
      rubric: [
        {
          id: 'self-contained',
          text: 'Explains that self-contained tokens stay valid until they expire',
          weight: 3,
          level: 'must',
        },
        {
          id: 'sessions',
          text: 'Bounds application sessions so they honour termination',
          weight: 2,
          level: 'must',
        },
        {
          id: 'step-up-check',
          text: 'Checks current state for the few operations that cannot accept token lifetime',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    failure: {
      brief:
        'Walk through the failures: the provider, a subsidiary directory, the key set, provisioning, and a compromised credential.',
      prompts: [
        'What still works when the provider is unavailable?',
        'What happens if provisioning fails to disable a leaver in one application?',
      ],
      reference:
        "- **Provider unavailable:** new sign-ins and token refreshes fail. Signed-in applications keep their sessions, services keep validating tokens locally with cached keys, and workloads keep their tokens until they expire. Break-glass access comes in two kinds: local accounts in critical systems, for when the provider is unavailable, and one or two cloud-only accounts in the provider, not federated and excluded from conditional access, for when it is misconfigured. All use FIDO2 keys where the system supports them, kept in a safe under split custody, are alerted on every use, and are rotated after use.\n- **A subsidiary directory unavailable:** only its people cannot sign in; others are unaffected.\n- **Key set unreachable:** services keep their cached keys; a service that has never fetched them cannot start validating and should fail closed.\n- **Provisioning failure:** deactivation retries, and a daily reconciliation compares each application's accounts with the provider's; any active account of a leaver is an alert.\n- **Compromised credential:** revoke the user's sessions and refresh tokens at the provider; the residual window is the access token lifetime. For a compromised workload, revoke its identity; for a compromised signing key, rotate immediately, remove it from the key set and force every verifier to refresh, including any persisted copy, because its `kid` is already known and an unknown-key refetch will never fire; every token signed with it becomes invalid.",
      rubric: [
        {
          id: 'degraded-mode',
          text: 'Describes what keeps working without the provider and how administrators get in',
          weight: 3,
          level: 'must',
        },
        {
          id: 'reconcile-accounts',
          text: 'Reconciles application accounts against the provider to catch failed deprovisioning',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'compromise',
          text: 'Plans revocation for users, workloads and signing keys with their residual windows',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    security: {
      brief:
        'Build a short threat model for the platform: assets, attackers, and the controls for the most likely attacks.',
      prompts: [
        'Which token would an attacker most like to steal, and what limits its use?',
        'Where is the help desk in your threat model?',
      ],
      reference:
        "**Assets:** signing keys, administrator accounts, federation configuration and certificates, HR-connector and SCIM credentials, refresh tokens, workload identities, and the engineering drawings behind them.\n\n**Attackers:** phishing and ransomware crews, departing staff and contractors, an attacker inside a compromised subsidiary, and careless or malicious administrators.\n\n**Likely attacks and controls:**\n- **Phishing of credentials and one-time codes:** phishing-resistant factors for administrators and sensitive applications; conditional access on device and location; number matching and a limit on push prompts against push bombing.\n- **Compromised or careless subsidiary directory:** each federated directory may assert only users in its own domains; accounts are linked by issuer and immutable subject, never by e-mail; groups that grant access to group-wide applications are mastered at the central provider, not passed through; changes to federation certificates need two people and raise an alert.\n- **Session theft** by infostealers or adversary-in-the-middle phishing: sessions no longer than the degraded-mode hour for sensitive applications, device conditions, and re-authentication for critical actions.\n- **Consent and app-registration abuse:** user consent to third-party applications is off; new registrations are reviewed for redirect URIs and scopes.\n- **Credentials in logs:** tokens, codes and assertions are never logged.\n- **Token theft and replay:** short access tokens; refresh tokens rotated, or sender-constrained with DPoP, and a backend-for-frontend for drawing applications; audiences per resource server so a token for one API is rejected by another; sender-constrained tokens (mutual TLS or DPoP) for the most sensitive APIs.\n- **Token substitution:** resource servers check `iss`, `aud`, `exp` and `nbf` with a small leeway, the signature with an allow-listed algorithm, and the token type: `typ: at+jwt` where the provider follows RFC 9068, otherwise an audience that is never a client id plus a claim that tells the two kinds apart. ID tokens are never accepted as access tokens.\n- **Redirect and code interception:** exact redirect URI matching, PKCE and `state`.\n- **Help desk social engineering:** recovery needs an in-person or video identity check, or approval by the manager in an authenticated tool, never by phone; it issues a short-lived single-use access pass and notifies the user on every channel. Help-desk staff cannot reset administrators' factors.\n- **Leaked workload secrets:** no long-lived secrets; workload identities expire in hours and are bound to a deployment.\n- **Malicious or careless administrators:** separation of duties, two-person approval for changes to signing keys and federation, and audit to a system the administrators cannot modify.",
      rubric: [
        {
          id: 'threat-model',
          text: 'Names assets, likely attackers and controls rather than a generic list',
          weight: 3,
          level: 'must',
        },
        {
          id: 'token-controls',
          text: 'Limits stolen tokens by lifetime, audience and, where needed, sender constraint',
          weight: 2,
          level: 'must',
        },
        {
          id: 'validation',
          text: 'Lists and justifies the checks a resource server makes: signature with an allow-listed algorithm and the configured key set, iss, aud, exp and nbf with bounded skew, token type, then scope',
          weight: 2,
          level: 'must',
        },
        {
          id: 'recovery-threat',
          text: 'Treats account recovery and the help desk as an attack path',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'admin',
          text: 'Controls administrators with separation of duties and tamper-resistant audit',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on.',
      prompts: ['How would you notice a leaver who still has access?', 'Which signals show an attack in progress?'],
      reference:
        '- **Lifecycle:** time from HR event to disablement at the provider and to deactivation in each application; any leaver with an active account anywhere.\n- **Sign-in:** failure rates by reason, multi-factor denials, sign-ins from new countries or devices for administrators, and impossible travel.\n- **Tokens:** issuance by client and scope; refresh token reuse (a sign of theft when rotation is on); token requests per workload, to catch a workload fetching per call.\n- **Validation failures** in resource servers by reason and `kid` (audience, expiry, unknown key): a spike of unknown keys after a rotation, or of wrong audiences after a deployment.\n- **Break-glass use**, alerted immediately.\n- **Provider health:** sign-in latency and error rate, from the provider and from synthetic sign-ins.',
      rubric: [
        {
          id: 'lifecycle-metric',
          text: 'Measures time to remove access and alerts on any leaver still active',
          weight: 3,
          level: 'must',
        },
        {
          id: 'validation-reasons',
          text: 'Breaks down validation failures by reason and key identifier',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'attack-signals',
          text: 'Monitors signals of attack such as refresh reuse and administrator anomalies',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    cost: {
      brief:
        'Compare the cost of running a provider with buying one, and the cost of the migration. Prices are fictional.',
      prompts: [
        'What does each option cost per year, and what does it buy?',
        'What is the largest cost that is not on an invoice?',
      ],
      reference:
        'With fictional prices, a managed workforce provider costs about **€5 per user per month**, about **€1.0 million a year** for 17,000 accounts. A self-hosted provider has no per-user fee but needs about three engineers with identity expertise, an on-call rota, and infrastructure in several zones: about **€700,000 a year**, before the cost of a security incident in a system that must not fail.\n\nThe largest cost is not on an invoice: **migrating 220 applications** to one issuer, replacing 2,000 shared keys with workload identities, and the access reviews that follow. Ordering the migration by risk (drawing systems, administrator consoles, internet-facing applications first) spends that effort where it reduces the most risk.',
      rubric: [
        {
          id: 'compare',
          text: 'Compares buying and running including staff and on-call',
          weight: 2,
          level: 'must',
        },
        {
          id: 'migration-cost',
          text: 'Counts the migration of applications and workloads as the main cost and orders it by risk',
          weight: 2,
          level: 'senior',
        },
      ],
    },
  },
  capacity: {
    givens: [
      {
        label: 'Workforce and contractor accounts',
        value: '17,000',
      },
      {
        label: 'Share who sign in during the busiest hour',
        value: '70%',
      },
      {
        label: 'Workloads using client credentials (instances)',
        value: '2,000',
      },
      {
        label: 'Lifetime of a workload access token',
        value: '15 minutes',
      },
      {
        label: 'Share of the lifetime after which a cached token is renewed',
        value: '80%',
      },
      {
        label: 'Service-to-service calls at peak',
        value: '4,000 per second',
      },
      {
        label: 'Key-set cache lifetime in each workload',
        value: '10 minutes',
      },
    ],
    steps: [
      {
        id: 'peak-signins',
        prompt: 'How many sign-ins per second happen in the busiest hour?',
        unit: 'sign-ins/second',
        expected: 3.31,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '17,000 × 70% = 11,900 sign-ins ÷ 3,600 seconds ≈ **3.3 sign-ins/second**.',
      },
      {
        id: 'workload-tokens',
        prompt:
          'If every workload caches its token and renews it at 80% of its lifetime, how many token requests per second do workloads make?',
        unit: 'requests/second',
        expected: 2.78,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: 'A token is renewed every 15 × 60 × 0.8 = 720 seconds. 2,000 ÷ 720 ≈ **2.8 requests/second**.',
      },
      {
        id: 'cache-factor',
        prompt:
          'If workloads fetched a token for every call instead, how many times more token requests would the provider receive?',
        unit: 'times',
        expected: 1440,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '4,000 requests/second ÷ 2.78 ≈ **1,440 times** as many.',
      },
      {
        id: 'jwks-rate',
        prompt: 'How many key-set requests per second do workloads make in steady state?',
        unit: 'requests/second',
        expected: 3.33,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '2,000 workloads ÷ (10 × 60 seconds) ≈ **3.3 requests/second**. A rotation that sends every workload to fetch at once is a burst of 2,000.',
      },
    ],
  },
  variants: [
    {
      id: 'managed-broker',
      title: 'Managed identity provider as the single issuer, federating subsidiary directories',
      graph: {
        nodes: [
          {
            id: 'people',
            kind: 'client',
            label: 'Employees and contractors (browsers, mobile, CLI)',
            pos: [0, 120],
          },
          {
            id: 'idp',
            kind: 'external',
            label: 'Managed identity provider (single issuer)',
            pos: [260, 0],
          },
          {
            id: 'sub-dirs',
            kind: 'external',
            label: 'Subsidiary directories (federated)',
            pos: [520, 0],
          },
          {
            id: 'hr',
            kind: 'external',
            label: 'HR system',
            pos: [520, -120],
          },
          {
            id: 'gw',
            kind: 'api-gateway',
            label: 'Gateway for internal APIs',
            pos: [260, 220],
            instances: 3,
          },
          {
            id: 'apps',
            kind: 'service',
            label: 'Applications (own sessions, own authorization)',
            pos: [260, 120],
            instances: 6,
          },
          {
            id: 'apis',
            kind: 'service',
            label: 'Internal services (local token validation)',
            pos: [520, 220],
            instances: 8,
          },
          {
            id: 'workloads',
            kind: 'worker',
            label: 'Jobs and workloads (runtime-issued identity)',
            pos: [520, 340],
            instances: 20,
          },
          {
            id: 'app-db',
            kind: 'sql-db',
            label: 'Application permissions by subject',
            pos: [780, 120],
          },
          {
            id: 'siem',
            kind: 'monitoring',
            label: 'Security monitoring (sign-ins, validation failures, lifecycle)',
            pos: [780, 340],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'people',
            to: 'apps',
            kind: 'sync',
            label: 'HTTPS',
          },
          {
            id: 'e2',
            from: 'apps',
            to: 'idp',
            kind: 'sync',
            label: 'OIDC code flow with PKCE',
          },
          {
            id: 'e3',
            from: 'idp',
            to: 'sub-dirs',
            kind: 'sync',
            label: 'federated authentication',
          },
          {
            id: 'e4',
            from: 'hr',
            to: 'idp',
            kind: 'async-publish',
            label: 'joiners, movers, leavers',
          },
          {
            id: 'e5',
            from: 'idp',
            to: 'apps',
            kind: 'async-publish',
            label: 'SCIM provisioning, back-channel logout',
          },
          {
            id: 'e6',
            from: 'apps',
            to: 'gw',
            kind: 'sync',
            label: 'access token for the API audience',
          },
          {
            id: 'e7',
            from: 'gw',
            to: 'apis',
            kind: 'sync',
          },
          {
            id: 'e8',
            from: 'apis',
            to: 'idp',
            kind: 'cache',
            label: 'key set, cached',
          },
          {
            id: 'e9',
            from: 'workloads',
            to: 'idp',
            kind: 'sync',
            label: 'client credentials, cached tokens',
          },
          {
            id: 'e10',
            from: 'workloads',
            to: 'gw',
            kind: 'sync',
          },
          {
            id: 'e11',
            from: 'apps',
            to: 'app-db',
            kind: 'sync',
          },
          {
            id: 'e12',
            from: 'siem',
            to: 'idp',
            kind: 'observes',
          },
          {
            id: 'e13',
            from: 'siem',
            to: 'apis',
            kind: 'observes',
          },
        ],
      },
      whenToPrefer:
        'A group without a dedicated identity team, many applications, and directories that cannot be merged quickly. One issuer, bought rather than run, with federation for the subsidiaries and authorization left to the applications. This is the reference.',
      tradeoffs:
        "An external provider becomes a dependency for every sign-in and a per-user cost. Its features and outages are not under the group's control, so the degraded mode and break-glass access must be designed and tested.",
    },
    {
      id: 'self-hosted-central',
      title: 'Self-hosted central identity provider',
      graph: {
        nodes: [
          {
            id: 'people',
            kind: 'client',
            label: 'Employees and contractors',
            pos: [0, 120],
          },
          {
            id: 'lb',
            kind: 'load-balancer',
            label: 'Load balancer',
            pos: [200, 0],
            instances: 2,
          },
          {
            id: 'idp',
            kind: 'service',
            label: 'Self-hosted identity provider cluster',
            pos: [400, 0],
            instances: 3,
          },
          {
            id: 'idp-db',
            kind: 'sql-db',
            label: 'Identity database (users, sessions, clients)',
            pos: [640, 0],
          },
          {
            id: 'idp-standby',
            kind: 'replica',
            label: 'Identity database standby',
            pos: [640, -120],
          },
          {
            id: 'apps',
            kind: 'service',
            label: 'Applications',
            pos: [200, 200],
            instances: 6,
          },
          {
            id: 'apis',
            kind: 'service',
            label: 'Internal services',
            pos: [400, 200],
            instances: 8,
          },
          {
            id: 'dirs',
            kind: 'external',
            label: 'Subsidiary directories',
            pos: [640, 120],
          },
          {
            id: 'app-db',
            kind: 'sql-db',
            label: 'Application permissions by subject',
            pos: [0, 300],
          },
          {
            id: 'mon',
            kind: 'monitoring',
            label: 'Monitoring',
            pos: [400, 340],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'people',
            to: 'apps',
            kind: 'sync',
          },
          {
            id: 'e2',
            from: 'apps',
            to: 'lb',
            kind: 'sync',
            label: 'OIDC',
          },
          {
            id: 'e3',
            from: 'lb',
            to: 'idp',
            kind: 'sync',
          },
          {
            id: 'e4',
            from: 'idp',
            to: 'idp-db',
            kind: 'sync',
          },
          {
            id: 'e5',
            from: 'idp-db',
            to: 'idp-standby',
            kind: 'replication',
          },
          {
            id: 'e6',
            from: 'idp',
            to: 'dirs',
            kind: 'sync',
            label: 'federation',
          },
          {
            id: 'e7',
            from: 'apps',
            to: 'apis',
            kind: 'sync',
          },
          {
            id: 'e8',
            from: 'apis',
            to: 'idp',
            kind: 'cache',
            label: 'key set',
          },
          {
            id: 'e9',
            from: 'mon',
            to: 'idp',
            kind: 'observes',
          },
          {
            id: 'e10',
            from: 'apps',
            to: 'app-db',
            kind: 'sync',
          },
        ],
      },
      whenToPrefer:
        'An organisation with an identity team, requirements to keep identity data in-house, or needs a managed provider cannot meet, such as unusual protocols or air-gapped sites.',
      tradeoffs:
        'The group runs, patches, scales and secures a system whose compromise is a compromise of everything. Availability, key management and upgrades are its own work, around the clock.',
    },
    {
      id: 'direct-federation',
      title: "Applications trust each subsidiary's provider directly",
      graph: {
        nodes: [
          {
            id: 'people',
            kind: 'client',
            label: 'Employees and contractors',
            pos: [0, 120],
          },
          {
            id: 'apps',
            kind: 'service',
            label: 'Applications (each trusts several issuers)',
            pos: [260, 120],
            instances: 6,
          },
          {
            id: 'idp-a',
            kind: 'external',
            label: 'Subsidiary A provider',
            pos: [520, 0],
          },
          {
            id: 'idp-b',
            kind: 'external',
            label: 'Subsidiary B provider',
            pos: [520, 120],
          },
          {
            id: 'idp-c',
            kind: 'external',
            label: 'Subsidiary C provider',
            pos: [520, 240],
          },
          {
            id: 'apis',
            kind: 'service',
            label: 'Internal services',
            pos: [260, 300],
            instances: 8,
          },
          {
            id: 'app-db',
            kind: 'sql-db',
            label: 'Application permissions',
            pos: [0, 300],
          },
          {
            id: 'mon',
            kind: 'monitoring',
            label: 'Monitoring',
            pos: [520, 380],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'people',
            to: 'apps',
            kind: 'sync',
          },
          {
            id: 'e2',
            from: 'apps',
            to: 'idp-a',
            kind: 'sync',
          },
          {
            id: 'e3',
            from: 'apps',
            to: 'idp-b',
            kind: 'sync',
          },
          {
            id: 'e4',
            from: 'apps',
            to: 'idp-c',
            kind: 'sync',
          },
          {
            id: 'e5',
            from: 'apps',
            to: 'apis',
            kind: 'sync',
          },
          {
            id: 'e6',
            from: 'apps',
            to: 'app-db',
            kind: 'sync',
          },
          {
            id: 'e7',
            from: 'mon',
            to: 'apps',
            kind: 'observes',
          },
        ],
      },
      whenToPrefer:
        'A short transition, or a loose federation of companies that will not share an issuer. No central component to buy or run.',
      tradeoffs:
        "Every application must trust and configure several issuers, defend against mix-up attacks between them (checking the `iss` response parameter of RFC 9207), map their different claims, and handle each one's rotation and outage; the same person may appear as several identities; and lifecycle events must reach every application from every source. The trust surface grows with every application.",
    },
  ],
  checks: [
    {
      id: 'issuer-present',
      title: 'An external issuer or federated directory is connected',
      check: {
        t: 'edge',
        from: {
          kind: ['service', 'worker'],
        },
        to: {
          kind: 'external',
        },
        kinds: ['sync'],
      },
      severity: 'required',
      rationale:
        'Applications and services must get identity from an issuer they trust; the diagram must show where tokens come from.',
    },
    {
      id: 'client-path',
      title: 'People reach applications',
      check: {
        t: 'path',
        from: {
          kind: 'client',
        },
        to: {
          kind: 'service',
        },
      },
      severity: 'required',
      rationale: 'Sign-in starts with a person using an application.',
    },
    {
      id: 'no-client-store',
      title: 'Clients do not reach stores directly',
      check: {
        t: 'no-edge',
        from: {
          kind: 'client',
        },
        to: {
          kind: ['sql-db', 'nosql-db', 'redis', 'kafka', 'object-storage'],
        },
      },
      severity: 'anti-pattern',
      rationale: 'A client that reaches a store bypasses authentication and every authorization decision.',
    },
    {
      id: 'permissions-store',
      title: 'Applications keep their own permissions',
      check: {
        t: 'edge',
        from: {
          kind: 'service',
        },
        to: {
          kind: ['sql-db', 'nosql-db'],
        },
      },
      severity: 'recommended',
      rationale:
        "Fine-grained authorization belongs to the applications; it needs a store they own. The check cannot tell an application's store from the provider's own database.",
    },
    {
      id: 'cached-keys',
      title: 'Services validate with a cached key set',
      check: {
        t: 'edge',
        from: {
          kind: 'service',
        },
        to: {
          kind: ['external', 'service'],
        },
        kinds: ['cache'],
      },
      severity: 'recommended',
      rationale: 'Validating tokens locally with a cached key set keeps the provider off the path of every request.',
    },
    {
      id: 'observed',
      title: 'Security monitoring is part of the design',
      check: {
        t: 'count',
        sel: {
          kind: 'monitoring',
        },
        min: 1,
      },
      severity: 'recommended',
      rationale:
        'Leavers with active accounts, refresh token reuse and validation failures are only seen if they are collected.',
    },
  ],
  injections: [
    {
      id: 'provider-unavailable',
      kind: 'slow-downstream',
      narrative:
        "On a Monday at 08:20 the managed identity provider's sign-in and token endpoints start timing out for 50 minutes; its status page reports a regional problem. Its key-set endpoint answers intermittently. Staff arriving at work cannot sign in; some applications that were open since Friday still work, others log people out; several services start rejecting requests.",
      ask: 'Explain why some things kept working and others did not. What do you change so that an outage of the provider hurts less, and how do administrators get in to critical systems during one?',
      reference:
        "**What kept working:** applications with valid sessions, services validating access tokens locally with keys they had cached, and workloads whose tokens had not expired. Applications kept their own pages, but their calls to APIs with users' access tokens stopped within 8 minutes.\n\n**What failed:**\n- Every new sign-in and every token refresh.\n- Applications whose sessions are only as long as the access token and that refresh it silently: their users were logged out after at most 8 minutes.\n- Services that call the provider's introspection endpoint on every request, or that fetch the key set on start-up without a cache: they failed with the provider.\n- Workloads whose tokens expired during the outage.\n\n**Changes:**\n- Services validate JWT access tokens locally and **persist the last good key set**, so a restart during an outage still works.\n- Application sessions are decoupled from access token lifetime: a session of a few hours that is ended early by back-channel logout or SCIM deactivation, or re-checked with the provider every 8 minutes; if the provider cannot be reached, the session continues and the re-check is retried, while an answer that the account is disabled ends the session at once. This is the deliberate trade of the degraded mode. Termination is met by those mechanisms, not by making every request depend on the provider.\n- Workloads renew tokens well before expiry and, if renewal fails, keep the current token until it expires while alerting; lifetimes are not extended in an outage, because that is exactly when nobody is watching.\n- **Break-glass access:** local accounts in critical systems for when the provider is down, and one or two cloud-only provider accounts for when it is misconfigured; FIDO2 keys where supported, under split custody, alerted on every use, rotated after use, tested every quarter.\n\nA second identity provider for failover is possible but doubles the configuration of every application and the trust surface; for most groups a well-designed degraded mode is the better trade.",
      rubric: [
        {
          id: 'what-works',
          text: 'Explains which paths depend on the provider per request and which only at sign-in',
          weight: 3,
          level: 'must',
        },
        {
          id: 'local-keys',
          text: 'Validates locally and persists the key set across restarts',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'sessions',
          text: 'Decouples application sessions from access token lifetime while keeping termination fast',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'break-glass',
          text: 'Provides break-glass access with sealed credentials and alerting',
          weight: 2,
          level: 'must',
        },
        {
          id: 'no-extension',
          text: 'Refuses to extend token lifetimes during the outage',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Lengthen access tokens to 24 hours so outages do not log people out',
          why: 'A stolen token then works for a day, and a leaver keeps access for a day; termination and containment rank above convenience.',
        },
        {
          text: 'Add a second provider and let each application fail over between them',
          why: 'Every application must then trust two issuers with different keys and claims; the trust surface and configuration double for a rare event.',
        },
      ],
      studio: {
        initialState:
          'One managed provider issues all tokens; some services introspect every request; application session designs vary.',
        trigger:
          "The provider's sign-in and token endpoints time out for 50 minutes; its key-set endpoint is intermittent.",
        symptoms:
          '- Sign-in failures for everyone arriving at work.\n- Some applications log users out after a few minutes; others keep working.\n- Some services reject every request; others are unaffected.\n- Workloads report token renewal failures.',
        components: [
          'Managed identity provider',
          'Applications and their sessions',
          'Internal services',
          'Workloads',
          'Break-glass accounts',
        ],
        reasoning:
          "The split between what works and what fails maps exactly onto which components call the provider per request or per refresh, and which only at sign-in. The outage shows the design's hidden dependencies.",
        mitigation:
          'Tell staff to keep open sessions, use break-glass access for critical consoles, and restart nothing that would need to fetch the key set.',
        correction:
          'Local validation with a persisted key set, sessions decoupled from access token lifetime, early renewal for workloads, and tested break-glass accounts.',
        tradeoffs:
          'Longer application sessions survive outages and rely on back-channel logout and provisioning for termination; short sessions terminate faster on their own and fail during every outage.',
      },
    },
    {
      id: 'key-rotation-401s',
      kind: 'signing-key-rotation',
      narrative:
        "The provider rotates its token signing key on its yearly schedule: at 14:00 it adds the new key to the key set and starts signing all new tokens with it. Over the next ten minutes about a third of the group's services start rejecting every request with 401 Unauthorized. They are the services built on an older internal library that caches the key set for 24 hours and refreshes it only on schedule.",
      ask: 'Explain the outage, restore service, and change the services and the rotation procedure so that a rotation is a non-event.',
      reference:
        "**Mechanism:** new tokens carry the new key's `kid`. Services with a fresh key set find it; services that cached the key set before 14:00 do not, and the old library treats an unknown `kid` as an invalid token instead of a reason to look again. Every new token fails until their cache expires the next day.\n\n**Restore:** restart or trigger a key-set refresh in the affected services; do not ask the provider to roll back: a managed provider rarely does so on request, and a rollback only postpones the failure to the next rotation.\n\n**Fix the services:**\n- On an unknown `kid`, refetch the configured key set **once**, then retry validation, and reject the token if the key is still unknown; never take a key from the token's `jku`, `x5u` or `jwk` headers; rate-limit refetches per service (for example at most once every 30 seconds), so forged tokens with random `kid` values cannot make a service hammer the provider.\n- Respect the key set's HTTP caching headers for the regular refresh instead of a fixed 24 hours.\n- Validate with a maintained library configured with the issuer, audience and allowed algorithms, not a home-grown one.\n\n**Fix the procedure:** where the provider allows it, publish the next key in the key set well before signing with it (longer than any cache lifetime), and keep the old key published until every token it signed has expired. Run a rotation in a test environment that includes every library version in use.",
      rubric: [
        {
          id: 'unknown-kid',
          text: 'Explains that the services did not refetch on an unknown key identifier',
          weight: 3,
          level: 'must',
        },
        {
          id: 'refetch-limited',
          text: "Refetches the configured key set once, rate-limited, and rejects if the key is still unknown; never takes a key from the token's jku, x5u or jwk headers",
          weight: 3,
          level: 'must',
        },
        {
          id: 'publish-ahead',
          text: 'Publishes the next key before using it and retires the old one after its tokens expire',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'test-rotation',
          text: 'Tests rotation against every library in use',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Ask the provider to roll back to the old key',
          why: 'A managed provider rarely rolls back on request, and it only postpones the failure to the next rotation; if the rollback also removed the new key, tokens already signed with it would fail.',
        },
        {
          text: 'Disable signature validation until the caches refresh',
          why: 'Any forged token would then be accepted; an availability problem becomes a security incident.',
        },
        {
          text: 'Refetch the key set on every validation failure',
          why: 'Every malformed or forged token then triggers a request to the provider; an attacker can turn this into a flood.',
        },
      ],
      studio: {
        initialState:
          'Services validate tokens locally; one library caches the key set for 24 hours and ignores unknown key identifiers.',
        trigger: 'The provider adds a new signing key and immediately signs new tokens with it.',
        symptoms:
          '- About a third of services reject every request with 401.\n- Their logs show signature validation failures with an unknown key identifier.\n- Services on other libraries are unaffected.',
        components: [
          'Identity provider key set',
          'Services on the old library',
          'Services on maintained libraries',
          'Users and workloads',
        ],
        reasoning:
          'Failures that start at the rotation, affect only one library and name an unknown key identifier point to a cache that does not refresh on an unknown key, not to bad tokens.',
        mitigation: 'Force a key-set refresh or restart the affected services.',
        correction:
          'Refetch once on an unknown key with a rate limit, honour cache headers, maintained libraries, keys published ahead of use and retired after their tokens expire.',
        tradeoffs:
          'Refetching on unknown keys adds a dependency on the provider at the moment of rotation; never refetching makes every rotation an outage.',
      },
    },
    {
      id: 'audience-check-lost',
      kind: 'partial-deployment',
      narrative:
        "The drawings service is being moved to a new JWT library. The new version is rolled out to half its instances. A week later, a security test shows that the drawings service accepts an access token issued for the canteen menu application, which every employee and contractor can obtain, as long as the token has the right group claim. The old configuration checked the audience; the new library's configuration does not set one, so it accepts any audience.",
      ask: "Why is accepting another audience's token dangerous here? Contain it, and make sure no service can be deployed without its audience check.",
      reference:
        "**Why it matters:** an access token is meant for one resource server. If the drawings service accepts tokens for any audience, any application that receives users' tokens, including a small canteen application with weaker controls, can replay them to the drawings service. A compromise of the weakest application then becomes access to the most sensitive one. Token substitution like this is why the audience check exists.\n\n**Contain:** roll the drawings service back to the old version, or set the audience in the new configuration and redeploy; check its access logs since the rollout for tokens with other audiences and investigate any.\n\n**Prevent:**\n- A shared validation configuration per language that **requires** issuer, audience and algorithms and refuses to start without them.\n- A test in each service's pipeline that sends tokens with the wrong audience, wrong issuer, an expired time, `alg: none` and an ID token, and expects each to be rejected.\n- Audiences per resource server, and narrow scopes, so that even a valid token for the drawings service grants only what its client needs.\n- The same tests run against the canary instances of a rollout, not only before it.",
      rubric: [
        {
          id: 'substitution',
          text: 'Explains token substitution from a weaker application to a sensitive one',
          weight: 3,
          level: 'must',
        },
        {
          id: 'contain',
          text: 'Contains by rollback or configuration and investigates use since the rollout',
          weight: 2,
          level: 'must',
        },
        {
          id: 'fail-closed-config',
          text: 'Makes validation configuration fail closed when audience or issuer is missing',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'negative-tests',
          text: 'Adds negative tests for wrong audience, issuer, expiry, algorithm and ID tokens',
          weight: 2,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Rely on the group claim, since only drawing engineers have it',
          why: 'Group claims say who the user is, not which application the token was issued to; the canteen application receives tokens with the same groups.',
        },
        {
          text: "Accept any audience in the group's domain",
          why: "Every internal application's tokens become interchangeable, which is the problem itself.",
        },
      ],
      studio: {
        initialState: 'Half of the drawings service runs a new JWT library whose configuration has no audience.',
        trigger: 'A security test replays a token issued for the canteen application to the drawings service.',
        symptoms:
          '- The new instances accept the token; the old ones reject it with an audience error.\n- No alerts, because nothing failed.',
        components: [
          'Drawings service (two versions)',
          'Canteen application',
          'Identity provider',
          'Validation configuration',
        ],
        reasoning:
          'Acceptance on new instances only, with the old ones rejecting for audience, points to the audience check missing from the new configuration.',
        mitigation: 'Set the audience or roll back, and review logs for tokens with other audiences since the rollout.',
        correction:
          'Shared configuration that refuses to start without issuer and audience, and negative tests in every pipeline and canary.',
        tradeoffs:
          'A strict shared configuration makes unusual setups harder; letting each team configure validation makes this mistake possible again.',
      },
    },
  ],
  followUps: [
    {
      prompt:
        "A contractor's engagement ends on Friday at 17:00. Walk through how and when each of their accesses ends, and where it could survive.",
      difficulty: 'advanced',
      keyPoints: [
        'The end date in HR disables the account at the provider, which revokes sessions and refresh tokens',
        'Access tokens already issued stay valid until they expire, at most 8 minutes',
        'Applications with their own sessions end them through back-channel logout, by ending sessions on SCIM deactivation (counted only where the provider pushes deactivation within minutes, measured per application; otherwise paired with a re-check), or by their own re-check within 15 minutes',
        'Provisioning deactivates the account in applications that keep local accounts; reconciliation catches failures',
        'Anything not connected to the provider (local passwords, personal API keys, shared accounts) survives: finding those is the real work',
      ],
    },
    {
      prompt:
        'Before the platform goes live for the first subsidiary, the security lead asks you to walk through its operational readiness. Answer the questions they will ask.',
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means sign-in success and latency normal, leavers disabled within 5 minutes, no active accounts of leavers anywhere, validation failures low and explained',
        'Safe to degrade: new sign-ins during a provider outage; never violated: audience checks and no long-lived workload secrets; termination is delayed by an outage, because the provider cannot disable accounts or send logout and sessions continue by design; the delay is bounded by the outage, and leavers are disabled and reconciled as soon as the provider returns',
        'Most important failures: provider unavailable, a rotation with stale key caches, a lost audience check, failed deprovisioning',
        'Access: administrators with phishing-resistant factors, two-person approval for keys and federation, break-glass accounts sealed and alerted',
        'Sensitive data: sign-in logs and directory data are personal data; retention a year',
        'Recovery: degraded mode and break-glass; signing key compromise procedure rehearsed',
        'Rollout: applications migrated by risk with negative validation tests in each pipeline',
        'Cost: per-user fees of the managed provider, and the migration of 220 applications as the main effort',
      ],
    },
    {
      prompt:
        "The drawings team wants to put each user's project permissions in the access token so the service needs no database lookup. What do you advise?",
      difficulty: 'intermediate',
      keyPoints: [
        "Tokens should carry coarse attributes; fine-grained permissions change often and would be stale for the token's lifetime",
        'Large tokens travel on every request and may exceed header limits',
        'The application owns its permissions; it can cache them briefly by subject',
        'For a few critical actions it checks current permissions at that moment',
      ],
    },
  ],
  references: [
    {
      title: 'RFC 9700: Best Current Practice for OAuth 2.0 Security',
      url: 'https://www.rfc-editor.org/rfc/rfc9700',
      kind: 'spec',
    },
    {
      title: 'RFC 7636: Proof Key for Code Exchange by OAuth Public Clients',
      url: 'https://www.rfc-editor.org/rfc/rfc7636',
      kind: 'spec',
    },
    {
      title: 'RFC 9068: JSON Web Token (JWT) Profile for OAuth 2.0 Access Tokens',
      url: 'https://www.rfc-editor.org/rfc/rfc9068',
      kind: 'spec',
    },
    {
      title: 'RFC 8693: OAuth 2.0 Token Exchange',
      url: 'https://www.rfc-editor.org/rfc/rfc8693',
      kind: 'spec',
    },
    {
      title: 'OpenID Connect Core 1.0',
      url: 'https://openid.net/specs/openid-connect-core-1_0.html',
      kind: 'spec',
    },
    {
      title: 'OpenID Connect Back-Channel Logout 1.0',
      url: 'https://openid.net/specs/openid-connect-backchannel-1_0.html',
      kind: 'spec',
    },
    {
      title: 'RFC 7644: System for Cross-domain Identity Management: Protocol',
      url: 'https://www.rfc-editor.org/rfc/rfc7644',
      kind: 'spec',
    },
    {
      title: 'RFC 8725: JSON Web Token Best Current Practices',
      url: 'https://www.rfc-editor.org/rfc/rfc8725',
      kind: 'spec',
    },
    {
      title: 'RFC 8628: OAuth 2.0 Device Authorization Grant',
      url: 'https://www.rfc-editor.org/rfc/rfc8628',
      kind: 'spec',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references', 'rubric'],
    fingerprint: '46f07bec44ec206f',
    limitations:
      'Part 7A, security-focused review in three rounds by an independent model: claims checked against RFC 9068, RFC 8628 and OIDC Back-Channel Logout (fetched) and RFC 9700, 8693, 8725, 7523, 9449 and OIDC Core from knowledge; threat model, capacity and checks re-verified. Prices fictional. Cross-design pass fixes verified. No human or expert security review.',
  },
  studio: {
    statements: [
      {
        id: 'sso',
        kind: 'requirement',
        category: 'behaviour',
        text: "Employees and contractors sign in once with multi-factor authentication to the group's web, mobile and command-line applications.",
      },
      {
        id: 'termination',
        kind: 'requirement',
        category: 'security',
        text: 'A leaver cannot sign in within 5 minutes of the HR record and has no access to any application within 15 minutes, except applications listed as exceptions with their measured window.',
      },
      {
        id: 'no-shared-secrets',
        kind: 'requirement',
        category: 'security',
        text: 'Workloads use short-lived credentials bound to their deployment; no long-lived shared API keys remain.',
      },
      {
        id: 'degraded',
        kind: 'requirement',
        category: 'availability',
        text: "If the identity provider is unavailable, established application sessions keep working for at least an hour for their own pages; their calls to APIs with users' access tokens stop within 8 minutes, and calls between services last for the remaining token lifetime.",
      },
      {
        id: 'app-authz',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Applications receive verified identity and coarse attributes and make their own fine-grained authorization decisions.',
      },
      {
        id: 'out-of-scope',
        kind: 'exclusion',
        category: 'behaviour',
        text: 'Customer identity, physical access and privileged access to servers are out of scope.',
      },
      {
        id: 'volume',
        kind: 'assumption',
        category: 'traffic',
        text: '17,000 accounts, 70% signing in during the busiest hour, 2,000 workloads making 4,000 calls a second at peak.',
      },
      {
        id: 'hr-source',
        kind: 'assumption',
        category: 'behaviour',
        text: "HR records every employee's and contractor's start and end date reliably and on time.",
      },
      {
        id: 'subsidiary-directories',
        kind: 'assumption',
        category: 'other',
        text: "Unresolved: whether the subsidiaries' directories will be merged into one or federated indefinitely. The design federates; merging later changes provisioning, not applications.",
      },
      {
        id: 'data-location',
        kind: 'assumption',
        category: 'compliance',
        text: "Unresolved: whether sign-in logs may be stored by a provider outside the group's home country; legal has not answered.",
      },
      {
        id: 'no-identity-team',
        kind: 'constraint',
        category: 'other',
        text: 'There is no dedicated identity team; a platform team of six engineers will own the platform.',
      },
    ],
    invariants: [
      'Every application and service trusts exactly one issuer: enforced by a shared validation configuration that names the issuer and refuses to start without it.',
      'An access token is accepted only by the resource server it was issued for: enforced by an audience per resource server and a required audience check in every service.',
      'No ID token is accepted by an API: enforced by checking `typ: at+jwt` where the provider follows RFC 9068, and otherwise by an audience that is never a client id plus a claim that tells the two token kinds apart.',
      'Every account has an end: enforced by HR as the source of lifecycle, contractor end dates, and disablement driven from HR events.',
      'No workload holds a long-lived secret: enforced by runtime-issued identities that expire in hours and client authentication that accepts nothing else for new clients once the pilot confirms workload identity federation; until then `private_key_jwt` with automatic rotation.',
      "Verifiers accept a newly published signing key without an outage: enforced by one rate-limited refetch on an unknown `kid`, by confirming the provider's publish-ahead and retirement periods before go-live, and, for keys the group controls, by publishing before use and retiring after its tokens expire plus skew. SAML signing certificates are rolled over with each application in a coordinated change.",
    ],
    workflows: [
      {
        title: 'Signing in to a web application',
        steps: [
          'The application redirects to the provider with a PKCE challenge, state and nonce.',
          'The provider sends the user to their subsidiary directory, then applies multi-factor policy.',
          "The provider returns a code; the application's backend exchanges it with the verifier and private_key_jwt.",
          'The application validates the ID token, starts its own session, and keeps the refresh token server-side.',
        ],
      },
      {
        title: 'A workload calling another service',
        steps: [
          'The runtime gives the workload a short-lived identity bound to its deployment.',
          'The workload exchanges it for an access token for the target audience and caches it until 80% of its lifetime.',
          'The target service validates the token locally: signature, issuer, audience, expiry and type.',
          'If the call is on behalf of a user, the workload uses token exchange so the token names both.',
        ],
      },
      {
        title: 'Offboarding a leaver',
        steps: [
          'HR records the end date; the connector disables the account at the provider at the end date and time.',
          'The provider revokes sessions and refresh tokens and sends back-channel logout to applications that support it.',
          'SCIM deactivates the account in applications with local accounts.',
          'Access tokens expire within 8 minutes; a daily reconciliation alerts on any account of a leaver still active anywhere.',
        ],
      },
      {
        title: 'Rotating a signing key the group controls',
        steps: [
          'Publish the next key in the key set and wait longer than the longest cache lifetime.',
          'Start signing with the next key.',
          'Keep the old key published until every token it signed has expired, plus skew, then remove it.',
          'Watch validation failures by reason during the whole rotation.',
        ],
      },
    ],
    decisions: [
      {
        id: 'buy-or-run',
        topic: 'Managed identity provider or self-hosted',
        considerations:
          "The forces are a security-critical system, no identity team, nine directories to federate, cost per user, and where sign-in data may be stored.\n\nA sound record weighs a managed provider (mature features, operated around the clock, an external dependency and a per-user fee), a self-hosted provider (control and data location, a team to run and secure it), and a hybrid where a self-hosted broker fronts a managed provider (rarely worth its complexity).\n\n**Reversibility:** moving between providers is a migration of every application's configuration, made easier if applications only know a standard issuer and claims. **Validate** with a pilot subsidiary, measuring sign-in success, administration effort and incidents. **Reconsider** if data location rules or costs change, or if an identity team is formed.",
        rubric: [
          {
            id: 'operational-capacity',
            text: "Weighs the choice by the organisation's ability to operate a security-critical system",
            weight: 3,
            level: 'must',
          },
          {
            id: 'standard-interfaces',
            text: 'Keeps applications on standard protocols so the provider can change',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'data-location',
            text: 'Considers where identity data and logs are stored',
            weight: 1,
            level: 'senior',
          },
        ],
      },
      {
        id: 'token-lifetimes',
        topic: 'Lifetimes of access tokens, refresh tokens and application sessions',
        considerations:
          'The forces are fast termination, resilience during provider outages, user friction and load on the provider.\n\nA sound record weighs short access tokens with longer application sessions and back-channel logout (fast termination, needs logout support), longer access tokens (fewer refreshes, longer exposure of stolen tokens and leavers), and introspection on every request (immediate revocation, a dependency on the provider for every call).\n\n**Reversibility:** lifetimes are configuration, but applications may depend on them implicitly. **Validate** by measuring time to remove access for a test leaver in every application. **Reconsider** for individual applications whose risk is higher or lower than the default.',
        rubric: [
          {
            id: 'residual-window',
            text: 'States the residual access window each choice leaves',
            weight: 3,
            level: 'must',
          },
          {
            id: 'outage-effect',
            text: 'States what each choice does during a provider outage',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'per-app',
            text: 'Allows stricter choices for sensitive applications',
            weight: 1,
            level: 'senior',
          },
        ],
      },
      {
        id: 'authz-placement',
        topic: 'Where authorization decisions are made',
        considerations:
          'The forces are many applications with their own resources, coarse roles that the group shares, audits that ask who can do what, and tokens that are stale for their lifetime.\n\nA sound record weighs coarse roles in tokens with fine-grained permissions in applications (simple, permissions scattered), a central policy service that applications ask (consistent and auditable, a dependency per decision), and permissions embedded in tokens (no lookups, stale and large).\n\n**Reversibility:** moving an application to a policy engine later is contained to that application. **Validate** with a quarterly access review: can the owner list who can do what? **Reconsider** a central policy service when many applications share the same complex rules.',
        rubric: [
          {
            id: 'coarse-in-token',
            text: 'Keeps tokens to identity and coarse attributes',
            weight: 2,
            level: 'must',
          },
          {
            id: 'owner-decides',
            text: 'Leaves fine-grained decisions with the application that owns the resource',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'reviewable',
            text: 'Makes permissions reviewable for audits',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'migration-order',
        topic: 'In which order applications and workloads move to the platform',
        considerations:
          'The forces are 220 applications, 2,000 shared keys, limited team time, and the risk each one carries today.\n\nA sound record weighs migrating by risk (drawing systems, administrator consoles and internet-facing applications first), by ease (quick wins first to build momentum), and by subsidiary (one directory at a time). Shared keys are replaced as each consumer moves.\n\n**Reversibility:** each migration can be undone per application while its old sign-in remains. **Validate** by tracking remaining risk, not only the count of migrated applications. **Reconsider** the order when an incident shows a different risk.',
        rubric: [
          {
            id: 'justified-order',
            text: 'Chooses an order and justifies it by risk reduced against effort and momentum',
            weight: 3,
            level: 'must',
          },
          {
            id: 'keys',
            text: 'Plans the retirement of shared keys explicitly',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'measure',
            text: 'Tracks remaining risk as progress',
            weight: 1,
            level: 'staff',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-one-issuer',
        text: 'Every application and service trusts one issuer with a validation configuration that fails closed',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-audience',
        text: 'Tokens are bound to an audience and a short lifetime, and ID tokens never reach APIs',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-lifecycle',
        text: 'Every identity, human or workload, has an owner and an end, and termination is measured',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-degraded',
        text: 'The design states what works without the provider and how administrators get in',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-threats',
        text: 'Controls follow a threat model that includes phishing, token theft, the help desk and administrators',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-buy',
        text: "The choice to buy or run follows from the organisation's capacity to operate a security-critical system",
        weight: 2,
        level: 'staff',
      },
    ],
  },
})
