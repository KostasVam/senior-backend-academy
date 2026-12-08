# Security

Senior Backend Academy is a static site. It has no server, no accounts and no data
collection. Progress is stored in the visitor's own browser.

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
| Code sends data to another site | Content Security Policy `connect-src 'self'`; the network APIs are deleted from the worker | `vite.config.ts`, `src/features/code/engine/isolate.ts` |
| Code loads and runs remote scripts | `script-src 'self' 'wasm-unsafe-eval'`, with no `eval`; package loading is switched off | `vite.config.ts`, `python.worker.ts` |
| Code reads or changes saved progress | `indexedDB`, `caches`, `navigator.storage` and similar APIs are deleted from the worker; the engine refuses to run if any of them stays reachable | `isolate.ts`, both workers |
| Endless loop or runaway memory | The worker is terminated after ten seconds or when it crashes, and a fresh one is started | `engineClient.ts` |
| Huge output freezes the page | Printed output is capped at 8,000 characters as it is written; at most 500 rows are sent to the page | `grade.ts`, `sql.worker.ts` |
| One run affects the next | SQL: `DISCARD ALL` and a full schema reset before every run. Python: builtins, streams, hooks and imported modules are restored | `sqlRun.ts`, `grade.ts` |

A Playwright test (`tests/e2e/smoke.spec.ts`) runs Python that tries each network and
storage route, with the service worker blocked and allowed. It fails if any route is
reachable or any request leaves the origin.

### Known limits

- **The policy is a `<meta>` tag.** GitHub Pages cannot send HTTP headers, so the policy
  cannot use `frame-ancestors` or violation reporting.
- **Workers inherit the policy because they start from `blob:` URLs.** A browser that
  does not apply the page's policy to such workers is protected only by the deletion of
  the APIs inside the worker.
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
- The site has no login and no access control, and does not claim to have any. A GitHub
  Pages site is public.
- Exported progress files are validated before import (`src/domain/persistence`).
- The whole site runs under the same Content Security Policy as the Code Lab: scripts only
  from this site, no inline scripts, no `eval`, requests only to this site. Browser tests
  check that the policy is in the built page, that the browser refuses an injected inline
  script and a request to another origin, and that no page in the navigation requests
  another origin (`tests/e2e/security.spec.ts`).
- Progress stays in the browser (IndexedDB). The offline worker handles only this site's
  `GET` requests and stores only this site's files (`build/service-worker.js`,
  `tests/unit/serviceWorker.test.ts`).
