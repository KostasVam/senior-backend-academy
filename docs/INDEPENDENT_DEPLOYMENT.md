# Deploying your own Academy with the AI coach connector

Part 8.1, P8.1.4. For someone who wants their own copy of the Senior Backend Academy, with cloud sync and the
read-only `academy-mcp` connector, in their own GitHub and Supabase accounts.

> **Status.** Everything below was verified on a **local** Supabase stack only (`docs/AUTHORIZATION_GATE.md`,
> `docs/PART8_1_REPORT.md`). No hosted deployment of the connector exists yet, the Academy's own included, and no
> step has been run against Claude. Dashboard paths and provider behaviour come from the providers' documentation
> and can change; the Supabase OAuth 2.1 server is in beta. Treat this as a checklist to verify, not as a tested
> recipe.

Setting names in this guide were checked against the code: the function's environment reads
(`supabase/functions/academy-mcp/index.ts`, `auth.ts`, `learner.ts`), the migrations in `supabase/migrations/`, the
build (`build/mcpUrl.ts`, `.github/workflows/ci.yml`) and `supabase/config.jsonc`. No value is given here, only
names: every value is specific to your project.

## What you get, and what it costs

- A static site on GitHub Pages; progress stays in the browser unless a learner turns on cloud sync.
- Optional cloud sync with GitHub sign-in (Supabase Auth and Postgres, row-level security).
- Optional: the `academy-mcp` Edge Function. It lets an MCP client such as Claude search the public curriculum and,
  when a learner shares it, read a minimized summary of that learner's own progress. It writes nothing.

The Academy pays for no model inference. Learners bring their own AI client. The design assumes the Supabase **free
plan**; check its current terms on the provider's pricing page. As read when Part 8 was planned
(`docs/COACH_ARCHITECTURE.md`), Edge Functions on the free plan allowed 500,000 invocations a month and 2 s of CPU per
request. A free project **pauses after a week without activity** and has **no automatic database backups**
(`docs/CLOUD_SYNC_SETUP.md`). Going over a limit is an availability problem for your learners, not a bill, as long as
you do not upgrade the plan. Rate limits in the function are per isolate, not global.

## Warnings

- **Never run `supabase config push` against a hosted project.** `supabase/config.jsonc` is for the local stack: it
  enables the OAuth server, the token hook and `localhost` redirect URLs. Pushing it would overwrite your hosted Auth
  settings with local ones. Configure the hosted project in its dashboard.
- **No service-role or secret key in the function.** The function acts only with the learner's own token, so the
  database's row-level security stays in force. Its code reads no service-role or secret key, and if the key it uses
  for the Data API (`SUPABASE_ANON_KEY`, or `SUPABASE_PUBLISHABLE_KEY`) is a secret or service-role key, it refuses
  it and the private tools answer `not-configured` (`isPrivilegedKey` in `learner.ts`). Never set one as a function
  secret, a repository variable or a `VITE_` value.
- **Dynamic client registration stays off.** One pre-registered client per AI client you allow.
- **`supabase link` writes `supabase/.temp/`** in your checkout, including the hosted project's service versions. The
  local CLI then uses those versions for `supabase start`, which failed during Part 8. Keep local testing in a
  separate copy of `supabase/` (`--workdir`, as `docs/MCP_SETUP.md` describes), and never commit `.temp/` (it is
  gitignored).
- **Production database tests are never run.** `supabase test db` and `npm run test:cloud` create and delete users.
  Run them against a local stack only.

## 1. Fork and build

1. Fork the repository on GitHub. The code is MIT and the content CC BY-NC-SA 4.0 (`LICENSE`, `LICENSE-CONTENT.md`).
2. **Settings → Pages → Source: GitHub Actions.** A push to `main` runs `.github/workflows/ci.yml` and deploys. A
   Pages site is public, even from a private repository.
3. Locally: Node 24, `npm ci`, `npm run check`. Docker is needed only for the local Supabase stack.

Without any variable the build is local-only: no cloud sync and no connector.

## 2. Create the Supabase project

Follow `docs/CLOUD_SYNC_SETUP.md`, steps 1 to 5. In short:

1. Create a project; keep the database password in a password manager. Note the project ref.
2. Create a GitHub OAuth app with the callback `https://<project-ref>.supabase.co/auth/v1/callback`, and enter its
   client id and secret only in Supabase (Authentication → Providers → GitHub).
3. Authentication → URL Configuration: the **Site URL** is the site's exact root,
   `https://<owner>.github.io/<repository>/`, and the same URL is on the redirect allow list.

## 3. Apply the migrations

From your own machine, in your fork:

**Local signing key prerequisite.** Since Part 8.1, `supabase/config.jsonc` names a local JWT signing key file
(`signing_keys_path: ./signing_keys.json`). The CLI reads the config before every command, remote ones included, and
fails without that file. Create it once on your machine:

```sh
npx supabase gen signing-key --algorithm ES256 --append
```

The file is only for the local stack: it is gitignored, never committed, never uploaded, and it does not change the
hosted project's signing keys. Do not copy it into the dashboard, and never run `supabase config push`.

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

Pass `--remote`: in Supabase CLI 3.x, `db push` targets the local database unless `--remote` is given. Read what the
dry run lists before you apply anything. The migrations are, in order:

| Migration                          | What it creates                                                                                                                                                                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261211000000_progress_sync.sql` | Cloud sync: `progress`, `backups`, `sync_ops`, row-level security and the sync functions (Part 6.1)                                                                                                                                                   |
| `20261212000000_coach_access.sql`  | The authorization gate: RESTRICTIVE policies and a first-party guard in every sync function, so that tokens with a `client_id` claim get nothing; `coach_context`; `coach_status`; `private.coach_allowed_clients`; `private.coach_access_token_hook` |
| `20261213000000_coach_sharing.sql` | `coach_sharing`, the account's sharing state; `enable_coach_sharing`; stricter `push_coach_context` and `delete_coach_context`                                                                                                                        |

Apply all three even if you do not want the connector yet: the Coach page's "Share with my AI connector" switch calls
the functions of the last two, and without them turning it on fails and reverts.

## 4. Auth settings for the connector

Only needed for the connector. The local equivalents are in `supabase/config.jsonc`; on a hosted project set them in
the dashboard (not with `config push`).

| Setting                     | Value                                                                                                                                                     | Why                                                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GitHub provider             | As in step 2                                                                                                                                              | The consent page signs in the same way as the Academy                                                                              |
| OAuth 2.1 server (beta)     | Enabled. Authorization path `/oauth/consent/`, so the consent URL is the Site URL plus `oauth/consent/` (the static page `dist/oauth/consent/index.html`) | Issues tokens to the AI client                                                                                                     |
| Dynamic client registration | **Off**                                                                                                                                                   | No one can register a client of their own                                                                                          |
| Redirect allow list         | Add `https://<owner>.github.io/<repository>/oauth/consent/**`                                                                                             | The consent page signs in with GitHub and returns to itself with its `authorization_id`                                            |
| JWT signing keys            | Asymmetric (ES256 or RS256), so that `/auth/v1/.well-known/jwks.json` serves a public key                                                                 | The function verifies tokens with JWKS; it accepts only ES256 and RS256                                                            |
| Custom Access Token Hook    | Postgres function `private.coach_access_token_hook`                                                                                                       | Sets `aud` to the connector's resource URL for allowlisted clients only. Without it the function refuses every token (fail closed) |

Before you enable the OAuth server, the `coach_access` migration must be applied: it is what stops an OAuth token
from reading or changing sync data. Check, on the hosted project, the facts listed as "production checks" at the end
of `docs/AUTHORIZATION_GATE.md` (for example that hosted tokens carry `client_id`).

## 5. Register an OAuth client for Claude

Register one client, for example through the dashboard's OAuth apps page or the admin API from your own machine
(`auth.admin.oauth.createClient`; `docs/MCP_SETUP.md` shows the call):

- name: as you want it shown on the consent page;
- redirect URI, exactly: `https://claude.ai/api/mcp/auth_callback`;
- token endpoint authentication: **`client_secret_post`**. In the owner's acceptance (2026-12-13), the Claude web
  custom connector with a pre-registered confidential client sent `client_secret_post`, and a client registered as
  `client_secret_basic` failed at the token exchange after Allow. Other Claude clients or later versions may differ:
  Auth's log for `/oauth/token` names the method a failed exchange used.

The client secret is shown once. Keep it in a password manager and give it to the learner privately; never commit it
or paste it into a chat. Then put the client on the database allowlist (SQL editor, as `postgres`):

```sql
insert into private.coach_allowed_clients (client_id, resource, note)
values ('<client id>', 'https://<project-ref>.supabase.co/functions/v1/academy-mcp', 'Claude');
```

`resource` must be exactly the function URL, the same as `MCP_RESOURCE_URL` below. Either allowlist missing the client
fails closed.

## 6. Deploy the function and set its secrets

```sh
npx supabase functions deploy academy-mcp --no-verify-jwt
npx supabase secrets set <NAME>=<value> …
```

Both commands act on the linked project (step 3); in Supabase CLI 3.x another project is chosen with
`--remote=<project-ref>`, not `--project-ref`. `--no-verify-jwt` (also `verify_jwt: false` in `config.jsonc`) is required: the function performs its own, stricter
token checks and must answer unauthenticated requests with 401 and the RFC 9728 metadata. Deploying uploads the
function (with `_shared/catalogue.js`, `deno.json` and `deno.lock`); it does not change Auth settings.

| Name                                | Required            | Value                                                                                                                                                                              |
| ----------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ACADEMY_SITE_URL`                  | Yes                 | The published site, `https://<owner>.github.io/<repository>/`; the only place the function fetches the catalogue from                                                              |
| `MCP_RESOURCE_URL`                  | Yes                 | The function URL, `https://<project-ref>.supabase.co/functions/v1/academy-mcp`; required in each token's `aud`                                                                     |
| `MCP_AUTH_ISSUER`                   | Yes                 | `https://<project-ref>.supabase.co/auth/v1`                                                                                                                                        |
| `MCP_ALLOWED_CLIENT_IDS`            | Yes                 | Comma-separated OAuth client ids, the one from step 5                                                                                                                              |
| `MCP_ALLOWED_USER_IDS`              | Yes                 | Comma-separated user ids (UUIDs) allowed to use the connector, for example only your own                                                                                           |
| `MCP_JWKS_URL`                      | No                  | Defaults to `SUPABASE_URL` + `/auth/v1/.well-known/jwks.json`                                                                                                                      |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Set by the platform | Not set by you. `SUPABASE_URL` must be the issuer's own project, or the private tools answer `not-configured`; `SUPABASE_PUBLISHABLE_KEY` is read if `SUPABASE_ANON_KEY` is absent |

Without a complete, valid configuration the function answers `503 authorization-not-configured` to everything. None
of these values is a credential, but the allowlists say who may use the connector, so keep them as function secrets,
not in the repository.

## 7. Repository variables

In the fork: Settings → Secrets and variables → Actions → **Variables** (not secrets; these values are embedded in the
public site):

| Variable                        | Value                                                        | Effect                                                           |
| ------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | `https://<project-ref>.supabase.co`                          | Enables cloud sync; CI rejects any other form                    |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…`                                           | The public key; the build refuses a secret or service-role key   |
| `VITE_MCP_URL`                  | `https://<project-ref>.supabase.co/functions/v1/academy-mcp` | Shows the endpoint on the Coach page; CI rejects a non-https URL |

Set `VITE_MCP_URL` only once the function answers. Then push to `main` or run the workflow manually; the deploy job
builds with the variables and runs `npm run check:secrets`.

## 8. Check it

1. Without a token, the endpoint answers 401 with `WWW-Authenticate: Bearer resource_metadata="…/oauth-protected-resource"`,
   and `GET <endpoint>/oauth-protected-resource` returns the metadata naming your issuer:

   ```sh
   curl -si -X POST <endpoint> -H 'content-type: application/json' -d '{}'
   curl -s <endpoint>/oauth-protected-resource
   ```

2. Cloud sync still works for an ordinary session: sign in, sync, check the revision in Settings.
3. The Coach page shows "Connector endpoint: configured for this site".
4. Connect the client in Claude (`docs/CLAUDE_COACH_SETUP.md`) and run the acceptance steps A to J of
   `docs/PRODUCTION_CHANGE_SET_8_1.md` yourself. Until you have, do not describe the connector as working.

## Rolling back

| To undo                   | Do                                                                                                                                                                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The site variable         | Delete `VITE_MCP_URL` and redeploy; the Coach page says the connector is not configured                                                                                                                                                |
| The function              | `npx supabase functions delete academy-mcp`, or unset a required secret (503)                                                                                                                                                          |
| The client                | Delete the OAuth client and its row in `private.coach_allowed_clients`; revoke its grants                                                                                                                                              |
| The OAuth server and hook | Disable them in the dashboard. Issued access tokens stay valid until they expire (up to 3600 s)                                                                                                                                        |
| The coach migrations      | Usually not needed: they change nothing for first-party sessions. A full revert is `supabase/rollback/part8_1_coach_down.sql`, after the hook, the OAuth server and the function are off (`docs/PRODUCTION_CHANGE_SET_8_1.md`, step 2) |
