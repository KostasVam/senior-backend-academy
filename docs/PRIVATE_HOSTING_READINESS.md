# Private hosting readiness (Part 9B, P9B.14)

Date: 2026-12-20. **Read-only assessment. Nothing was changed**: the repository stays public, no hosting,
visibility, secret or authentication setting was touched, and no paid service was introduced. This page
separates four things that "private" can mean, says what each would take, and leaves the decisions to the
owner. Vendor facts were checked against the vendors' own documentation on 2026-12-20 (links below); where a
page did not settle a question, this page says so.

## Today

| Part | Where | Who can read it |
| --- | --- | --- |
| Source code and content (`src/content/`), answer keys included | GitHub repository, public | Anyone |
| The app | GitHub Pages, deployed by `ci.yml` on `main` | Anyone with the URL |
| Every question's body, answer key, rationale and model answer | Compiled into the app's JavaScript chunks (`virtual:content-bodies`, one chunk per source file since Part 9B) | Anyone who downloads the chunks |
| The coach catalogue (`dist/coach/…`: public sections and spoiler sections as static JSON) | GitHub Pages | Anyone; the MCP server reads it from `ACADEMY_SITE_URL` without a token |
| The MCP server (`academy-mcp`) | Supabase Edge Functions | Only with an OAuth token from the allowlisted client and user ids; 401 otherwise |
| Learner progress | The browser (IndexedDB); optionally Supabase (row-level security, one row per user) | The learner; the cloud copy only to the signed-in learner |
| The shared coach context | Supabase, behind the learner's consent | The learner's own connector, read-only |

So learner data is already private. What is public is the curriculum, including its answers. The Academy's
spoiler handling is educational (it keeps practice honest), not secrecy, as the coaching guide says.

## Four meanings of "private"

1. **Private source repository.** Hides the code and the content files on GitHub.
   - It does not hide the content if the app stays on a public site: the compiled chunks carry the same
     content, answers included.
   - GitHub Actions: standard GitHub-hosted runners are free in public repositories ("The use of standard
     GitHub-hosted runners is free: … In public repositories"). In a private repository the included use is a
     monthly amount: $12 for GitHub Free and $18 for GitHub Pro. Linux 2-core minutes cost $0.006, Windows 2-core
     $0.010, macOS $0.062. By our arithmetic that is about 2,000 and 3,000 Linux minutes a month. A full CI run
     here (check, cloud, projects, eight lab jobs when the labs change) uses far more than one hour of runner
     time, so **a private repository would very likely need paid minutes or fewer jobs**. Artifact storage is
     500 MB (Free) and 1 GB (Pro). Source: [GitHub Actions billing](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions).
   - GitHub Pages from a private repository: the plans page lists "GitHub Pages in public repositories" for
     GitHub Free, and "GitHub Pages" among Pro's tools for private repositories. **Not settled by the
     documentation read:** whether such a site is then public on the internet. Access-controlled publishing
     needs an organization on GitHub Enterprise Cloud ("To publish a GitHub Pages site privately, your
     organization must use GitHub Enterprise Cloud"). A privately published site "can only be accessed by
     people with read access to the repository". Sources: [GitHub's plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans),
     [Pages visibility](https://docs.github.com/en/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site),
     [privately published sites](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites).
2. **Private deployed app.** Only signed-in people can load the site.
   - GitHub Enterprise Cloud private Pages (above): a paid plan, and only people with read access to the
     repository.
   - Cloudflare Pages with Cloudflare Access: the Zero Trust free plan has a "50 user limit" and is "$0
     forever". Pages deployment URLs are public by default; Access protects preview deployments with one
     setting, and the `*.pages.dev` and custom domains need further steps that Cloudflare documents as known
     issues ("It is currently not possible to add a custom domain with a Cloudflare Access policy already
     enabled on that domain"). Sources: [Zero Trust plans](https://www.cloudflare.com/plans/zero-trust-services/),
     [preview deployments](https://developers.cloudflare.com/pages/configuration/preview-deployments/),
     [known issues](https://developers.cloudflare.com/pages/platform/known-issues/).
   - Either way the MCP server must still read the catalogue. Today it fetches it from the public site with no
     token. Behind Access it would need a service token or a copy of the catalogue it can reach, which is a
     change to `site.ts` and to production secrets: a separate decision.
3. **Authenticated curriculum access inside a public app.** The app shell stays public, but item bodies are
   served only to signed-in users, for example from a Supabase Storage private bucket ("Downloads with the
   user's JWT are subject to RLS policies. A signed URL gives access until it expires";
   [Supabase buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)).
   - This is a large change: bodies leave the build, the loader fetches them with the learner's token, offline
     use needs a signed-in first visit, and the free tier's storage and egress limits apply. Part 9B's
     item-scoped loading (bodies fetched per source file, with version checks) is the part that would carry
     over.
   - The start-up metadata would stay public, and it includes titles; titles must not give away answers (the
     schema already says so for questions).
4. **Private learner data.** Already in place: local by default, optional cloud sync with row-level
   security, coach sharing behind consent, and no telemetry. Part 9B added opt-in local diagnostics only
   (`localStorage['sba:diagnostics'] = '1'`), printed to the browser console and never sent anywhere.

## What exposes content today, and would have to change for (2) or (3)

- The compiled content chunks and the service worker's precache list of them.
- The coach catalogue files under `coach/`, read by the MCP server without a token.
- The search index and metadata in the start-up chunk (titles, tags, modules; no answers).
- `README.md` links and screenshots, and the repository itself while it is public.
- The MCP server's public curriculum tools need a token, so they are not an exposure in themselves. They
  return spoiler sections only on an explicit request (`includeSpoilers`).

## Decisions for the owner

1. **What should be private?** Learner data already is. If only the source should be private, the content
   still ships in the app: decide whether that matters.
2. **Budget.** A private repository with today's CI likely exceeds the included Actions amount. Private Pages
   needs Enterprise Cloud. Cloudflare Access is free up to 50 users but adds a second hosting provider.
3. **Coach connector.** Any option that hides the site needs a new way for `academy-mcp` to read the
   catalogue, with a production secret: a separate production change.
4. **Order, if pursued:** decide (1), then prototype on a preview deployment, never on production first.

No option above was started.
