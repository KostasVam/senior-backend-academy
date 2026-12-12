# Security

Senior Backend Academy is a static site with no data collection. Progress is stored in the
visitor's own browser. Optional cloud sync (Part 6.1), when the site's owner configures it,
stores a signed-in learner's progress in the owner's Supabase project. Its threats and
controls are in [docs/SYNC_THREAT_MODEL.md](docs/SYNC_THREAT_MODEL.md).

## Reporting a problem

Please do not describe a security problem in a public issue. If the repository's
**Security** tab offers "Report a vulnerability", use it. Otherwise, open an issue that
only asks the maintainer for a private contact. Include what you did, what happened,
and the browser you used.

## What the site protects, and how

### Code Lab

The Code Lab runs learner-written SQL (PostgreSQL compiled to WebAssembly, PGlite) and
Python (CPython compiled to WebAssembly, Pyodide) in the browser.

| Threat | Protection | Where |
|---|---|---|
| Code sends data to another site, including the optional cloud sync service | The workers are started by the Code Lab runner document (`runner.html`), whose own policy is always `connect-src 'self'`, even when the app's policy also allows the sync service; the network APIs are deleted from the worker | `build/csp.ts`, `src/runner/main.ts`, `src/features/code/engine/isolate.ts` |
| Code reads the sync session or triggers requests through messages | Workers have no `localStorage`, where the sync session is kept; the runner passes on only requests and results of fixed shapes, checked on both sides; no token, snapshot or sync client is ever sent to the runner | `protocol.ts`, `runnerBridge.ts`, `src/runner/main.ts` |
| Code loads and runs remote scripts | `script-src 'self' 'wasm-unsafe-eval'`, with no `eval`; package loading is switched off | `vite.config.ts`, `python.worker.ts` |
| Code reads or changes saved progress | `indexedDB`, `caches`, `navigator.storage` and similar APIs are deleted from the worker; the engine refuses to run if any of them stays reachable | `isolate.ts`, both workers |
| Endless loop or runaway memory | The worker is terminated after ten seconds or when it crashes, and a fresh one is started | `engineClient.ts` |
| Huge output freezes the page | Printed output is capped at 8,000 characters as it is written; at most 500 rows are sent to the page | `grade.ts`, `sql.worker.ts` |
| One run affects the next | SQL: `DISCARD ALL` and a full schema reset before every run. Python: builtins, streams, hooks and imported modules are restored | `sqlRun.ts`, `grade.ts` |

Two sets of Playwright tests check this:
- `tests/e2e/isolation.spec.ts` runs Python that tries each route: network, storage,
  `localStorage`, the sync service and the parent window. It runs with the service worker blocked
  and allowed, and fails if any route is reachable or any request leaves the origin.
- `tests/e2e/security.spec.ts` checks the runner's policy, and that a worker the runner starts
  cannot reach the sync service or another site even with its network APIs intact. That shows the
  browser control on its own, without the deletion of the APIs.

Both sets run in Chromium and Firefox, with and without a sync configuration in the build. A
build with a sync configuration points at a local stack.

### Known limits

- **The policy is a `<meta>` tag.** GitHub Pages cannot send HTTP headers, so the policy
  cannot use `frame-ancestors` or violation reporting.
- **Workers inherit the runner's policy because they start from `blob:` URLs.** A browser
  that does not apply a document's policy to such workers is protected only by the deletion
  of the APIs inside the worker.
- **The runner is a same-origin frame, not an origin boundary.** The browser enforces the
  network restriction through the worker's inherited policy. The application enforces the
  storage restriction (API deletion) and the message checks.
- **Same-origin requests are allowed.** The engines must load their own files from this
  site. Nothing on this origin accepts or stores data.
- **Grading is not tamper-proof.** It runs in the same tab and, for Python, in the same
  interpreter as the learner's code. It is designed so that honest mistakes fail, not to
  stop deliberate cheating. Scores are for the learner's own use.
- **Python module state.** Attributes patched on a standard-library module that the
  grading code itself had already loaded persist until the engine restarts.
- **PostgreSQL catalogue.** Deliberate changes to `pg_catalog` are not undone by the
  reset. They affect only the learner's own tab, until the page reloads.

Stronger isolation would need a host that sends headers, or engines running in a
sandboxed cross-origin frame. Changing the host is the owner's decision.

### The rest of the site

- No credentials, personal data, employer information or real production architecture
  are in the repository. Examples are generic and fictional.
- The site has no access control, and does not claim to have any. A GitHub Pages site is
  public. The optional GitHub sign-in protects synced progress only.
- Exported progress files are validated before import (`src/domain/persistence`).
- The whole site runs under the same Content Security Policy as the Code Lab: scripts only
  from this site, no inline scripts, no `eval`, requests only to this site. When cloud sync is
  configured, the main page may also connect to that one Supabase origin. The Code Lab
  runner never may. Browser tests
  check that the policy is in the built page, that the browser refuses an injected inline
  script and a request to another origin, and that no page in the navigation requests
  another origin (`tests/e2e/security.spec.ts`).
- Without cloud sync, progress stays in the browser (IndexedDB). The offline worker handles only this site's
  `GET` requests and stores only this site's files (`build/service-worker.js`,
  `tests/unit/serviceWorker.test.ts`).

### Cloud sync (optional)

Details are in `docs/SYNC_THREAT_MODEL.md` and `docs/SYNC_ARCHITECTURE.md`. In summary:

**Credentials and access**
- Only the project URL and the publishable key are in the frontend. The app refuses a secret or
  service-role key as its configuration, and the build is scanned for privileged credentials
  (`npm run check:secrets`).
- Every table has row-level security keyed to `auth.uid()`. The `anon` role has no privileges.
  Writes go through functions that take the user from the token, never from the request.
- `pgTAP` and API tests check, against a local stack, that one user cannot read, write, restore
  or delete another user's data. They also cover forged user ids, compare-and-swap, epochs,
  size limits and deletion.

**Sign-in and the session**
- Sign-in uses GitHub OAuth with PKCE and an exact redirect, and requests no extra scopes. The
  code is exchanged once, and removed from the address.
- The session is stored in `localStorage`. A static site cannot use HttpOnly cookies, so script
  running on this origin could read it. The Content Security Policy (no inline or third-party
  scripts) is the main control.

**Code Lab separation.** Learner code runs in workers created inside a separate runner document
whose policy keeps `connect-src 'self'`. Those workers cannot reach the sync service, the session
or IndexedDB. This is tested in Chromium and Firefox with sync configured in the build.

### AI coach connector (optional, Part 8.1)

Details are in `docs/COACH_THREAT_MODEL.md`, `docs/AUTHORIZATION_GATE.md` and `docs/MCP_SETUP.md`. Implemented and
verified on a local Supabase stack only; not deployed, and not tested with Claude yet (`docs/PART8_1_REPORT.md`).

- The `academy-mcp` Edge Function serves 11 read-only tools over MCP. Every request needs an OAuth 2.1 access token
  from the project's own Auth, verified with JWKS (ES256 or RS256), with exact issuer, audience (the function's URL,
  set by a Custom Access Token Hook for allowlisted clients only), expiry, role and `client_id`. Client and user
  allowlists are deployment secrets. A first-party session token is refused. No token: 401 with RFC 9728 metadata.
- Third-party tokens get nothing from the sync tables or functions: RESTRICTIVE policies and a first-party guard in
  every sync function, including the SECURITY DEFINER account deletion. They can read only the learner's own shared
  summary (`coach_context`) and sync revision, and only while sharing is on. Tested with real OAuth tokens (pgTAP and
  API tests).
- The function holds no service-role or secret key and refuses one; it reads with the learner's own token. No tool
  takes a user id, runs SQL or reads the progress snapshot. Nothing is written.
- Dynamic client registration is off. The consent page is a separate static page with its own strict Content
  Security Policy, and refuses to run in a frame.
- The Code Lab runner's policy is unchanged (`connect-src 'self'`): its documents and workers cannot reach the
  connector's origin (`tests/e2e/isolation.spec.ts`).
- Residual risks: access tokens stay valid for up to one hour after revocation; a client can read the account's own
  Auth record; rate limits are per isolate; the provider's OAuth server is in beta. No human security review.

**What is not claimed**
- No end-to-end encryption. The database operator can read synced progress.
- No compliance with any regulation.
- No complete protection against malicious script running on the same origin.
- No guarantee that every piece of data can be recovered.

The implementation was reviewed by AI models and by automated tests, not by an independent
human security reviewer.
