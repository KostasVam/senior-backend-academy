# Cloud sync: setup for the site owner

Cloud sync is optional and **off** by default. Until the owner completes the steps below, the
deployed site is local-only: it loads no sync code and contacts no other origin. This guide is
for the owner of the deployment. Learners need nothing from it.

Nothing here has been done for the production site. As of Part 6.1, production sync is **not
configured and not verified** (`docs/PART6_1_REPORT.md`). Every step is the owner's decision,
on the owner's own accounts.

## What is public and what is private

| Value | Where it goes | Public? |
| --- | --- | --- |
| Project URL `https://<project-ref>.supabase.co` | GitHub repository **variable** `VITE_SUPABASE_URL` | Public: embedded in the site |
| Publishable key `sb_publishable_…` | GitHub repository **variable** `VITE_SUPABASE_PUBLISHABLE_KEY` | Public: embedded in the site, and limited by row-level security |
| Secret keys `sb_secret_…`, legacy `service_role` key | Nowhere in this repository or its CI | **Private** |
| Database password and connection string | Your password manager; used only on your machine to apply migrations | **Private** |
| GitHub OAuth app client secret | Only in Supabase (Authentication → Providers → GitHub) | **Private** |

Rules:
- Never put a private value in a `VITE_` variable, a repository variable, a commit or an issue.
  A `VITE_` value is visible to every visitor.
- Do not paste private values into a chat with an assistant either.
- The build checks for this: `npm run check:secrets` fails on a secret key, a non-`anon` JWT or
  a remote connection string in `dist/`. The app also refuses to use a secret or service-role key
  as its configuration.

## Before you start

**Pause and cost**
- The Supabase free plan was the plan in mind at Part 6.1. Its terms can change, so check them
  on the provider's pricing page.
- A free project **pauses after a week without activity**. While it is paused, the site keeps
  working locally and shows "Cloud unavailable". Resume the project from the Supabase dashboard.
- The free plan has **no automatic database backups**. The Academy keeps its own bounded history
  (up to 7 versions, 30 days) in the same database. That protects against mistakes, not against
  losing the project. Learners should still export a file from time to time.

**Who can sign in**
- The site is public, so any GitHub user who finds it can sign in and store their own progress
  in your project.
- For personal use: sign in on your own devices first, then turn off new sign-ups (step 4).

**Region.** Pick an EU region if you prefer data in the EU: Frankfurt (eu-central-1), Ireland
(eu-west-1), Paris (eu-west-3) or Stockholm (eu-north-1). The generic "Europe" choice may place
the project elsewhere. Choosing a region is not a compliance claim, and the Academy makes none.

## Steps

### 1. Create the project

Create a Supabase project and note its project ref (the `<project-ref>` in the URL). Keep the
database password in your password manager.

### 2. Apply the schema, from your own machine

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

`db push` applies `supabase/migrations/`. It creates three tables (`progress`, `backups`,
`sync_ops`) with row-level security, and the functions the app calls.

Check the result with the database tests. **Run them only against a local stack, never against
production:** they create and delete users.

```sh
npx supabase start
npx supabase test db
npm run test:cloud
```

### 3. Create the GitHub OAuth app

In GitHub, go to Settings → Developer settings → OAuth Apps → New OAuth App.

| Field | Value |
| --- | --- |
| Homepage URL | The site's address, e.g. `https://<owner>.github.io/<repository>/` |
| Authorization callback URL | `https://<project-ref>.supabase.co/auth/v1/callback` |

Generate a client secret. Enter the client id and the secret **only** in Supabase (step 4).

### 4. Configure authentication in Supabase

1. **Authentication → Providers → GitHub:** enable it, and enter the client id and secret.
2. **Authentication → URL Configuration:**
   - Set the **Site URL** to the site's exact root, e.g. `https://<owner>.github.io/<repository>/`.
   - Add the **same exact URL** to the redirect allow list.
   - Do not use wildcards: an exact URL is what the provider recommends for production.
3. Optional: turn off email sign-up. The Academy offers only GitHub sign-in.
4. Optional, after your own devices have signed in: turn off new user sign-ups, so that strangers
   cannot create accounts in your project. Existing accounts keep working.

### 5. Give the deployment the public values

In the GitHub repository, go to Settings → Secrets and variables → Actions → **Variables** (not
Secrets, since these are public). Add:

- `VITE_SUPABASE_URL` = `https://<project-ref>.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_…`

The next push to `main` builds the deployment with them (`.github/workflows/ci.yml`, "Build for
deployment"). That step:
- refuses any URL other than a hosted Supabase project;
- runs the credential check;
- adds the project origin, and only that origin, to the main page's `connect-src`.

The Code Lab runner keeps `connect-src 'self'`. Tests never run against your project.

### 6. Verify, by hand, on two devices

The automated tests cover all of this against a local stack. Production needs this one manual
check:

1. Device A: Settings → Cloud sync → **Sign in with GitHub**.
   - On the GitHub consent screen, note which permissions are requested. The Academy asks for no
     extra scopes; the default identity scopes were not confirmed during development.
2. Device A: answer a question, then choose **Upload and turn on sync**. The indicator shows
   "Synced".
3. Device B: sign in and choose a profile. Turn on sync. The answer appears.
4. Make a change on B, then Sync now on A: the change arrives.
5. In the Supabase table editor, check two things:
   - `progress` holds one row per account.
   - A request with the publishable key alone, without signing in, is refused (the `anon` role
     has no privileges on these tables).
6. Open the Code Lab and run SQL and Python: they still work. That learner code cannot reach the
   project is tested by the isolation probe on every push, with sync configured in the build
   (`tests/e2e/isolation.spec.ts`, CI cloud job).

Only after this check may the site be described as having working cloud sync.

## Turning it off

- **Stop offering sync:** delete the two repository variables and push. The site becomes
  local-only again. Learners keep their local progress; the cloud data stays until deleted.
- **Delete the data:** learners can delete their own cloud data or account from Settings. The
  owner can delete the Supabase project.

## Checking these facts again

The provider facts behind this guide were gathered on 2026-12-11 (`docs/PART6_1_PLAN.md`). They
include plan limits, key formats, the PKCE flow, the redirect rules and the regions. Check them
against the provider's current documentation before relying on them.
