# Cloud sync: setup for the site owner

Cloud sync is optional and **off** by default for every learner. A deployment built without the
two repository variables (step 5) is local-only: it loads no sync code and contacts no other
origin. This guide is for the owner of the deployment. Learners need nothing from it. Every step
is the owner's decision, on the owner's own accounts.

## Production status

**Configured.** For the production site, the owner has:
- created the Supabase project `backend-engineering-academy` (ref `rgxwzfyqyqafhnwsndyq`,
  https://rgxwzfyqyqafhnwsndyq.supabase.co);
- applied the migration `20261211000000_progress_sync.sql`;
- configured GitHub OAuth;
- set the repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Their
  names were checked with `gh variable list`; no values were printed.

The deployed site's CSP `connect-src` includes the production project origin.

**Verified manually, by the owner only, on 2026-12-12.** The owner signed in with GitHub on the live Academy,
turned on sync, and checked the stored row in the Supabase dashboard:

| Field | Observed value |
| --- | --- |
| Status | Synced |
| Cloud revision | 1 |
| Database revision | 1 |
| Epoch | 1 |
| Data version | 5 |
| Snapshot size | 77,434 bytes |

**Further owner checks, reported on 2026-12-12** (owner-operated; recorded as reported):
- A mobile device signed in and reached cloud revision 2 with one sync conflict. The owner resolved the conflict, then
  made full progress exports and production schema and public-data backups, stored outside the repository.
- Synchronization in both directions between the devices verified.
- Python and SQL Code Lab exercises work with sync on.
- Only the owner's account exists in Supabase Auth, and new user registration is disabled.

**Pending.**
- data isolation from another account (needs a second account, and registration is disabled; see step 6);
- the remaining production security acceptance checks (`docs/PART6_1_REPORT.md`, "Production
  acceptance requirements").

Until the checklist passes, production sync must not be described as operational.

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

**Pass `--remote`.** In Supabase CLI 3.x, `db push` targets the **local** database unless
`--remote` is passed. The installed CLI, v3.6.0, describes it as "Local by default. Pass --remote
for the linked project". Without `--remote` the command does not touch the linked production
project. Run the `--dry-run` form first and check what it reports before applying anything.

`db push --remote` applies `supabase/migrations/` to the linked project. It creates three tables
(`progress`, `backups`, `sync_ops`) with row-level security, and the functions the app calls.

**New migrations.** No new migration is applied to production without the owner's approval, and
only after it has been verified against a local stack.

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

### 6. Production acceptance checklist (owner-operated)

The automated tests cover these scenarios against a local stack. On production, the owner runs
each step by hand.

**Rules for production**
- No automated tests against production. The database tests and the end-to-end suites create
  and delete users; they run only against a local stack.
- No reset, backup restore, cloud deletion or account deletion on the owner's real account. Use
  a separate test account for step (f).
- Export the real profile to a file before starting, and keep it.
- Record observations only: revisions, epochs, states shown in the app, and pass or fail. Do not
  record tokens, keys, e-mail addresses or the contents of notes.

**Done so far.** Device A (the owner's first browser) has signed in, turned on sync and uploaded
revision 1 (see "Production status"). Not yet recorded: which permissions the GitHub consent
screen requested. The Academy asks for no extra scopes.

**(a) A second device or browser profile**
1. On device B (another device, or a separate browser profile), open the live site and choose
   Settings → Cloud sync → **Sign in with GitHub**, with the same GitHub account as device A.
2. When the app asks how to reconcile B's local profile with the cloud copy ("Initial
   reconciliation required"), make the choice deliberately and record which one was taken.
3. Turn on sync on B and let it pull.
4. Check that B shows the answer made on A, and that the revision B reports matches the
   `progress` row in the dashboard.

Record: the reconciliation choice, the revision on B, the revision and epoch in the dashboard,
and pass or fail.

**(b) Updates in both directions**
1. On A, answer one question, then choose **Sync now**. Note the revision in the dashboard.
2. On B, choose **Sync now**. Check that the answer arrives and that the revision has
   incremented.
3. Repeat from B to A: answer on B, sync, then sync on A and check the answer and the revision.

Record: the revision before and after each direction, and pass or fail.

**(c) Conflicts with offline edits on both sides**
1. Take A and B offline.
2. Edit the same note differently on each device. A note edited differently on both sides is a
   conflict (`docs/SYNC_ARCHITECTURE.md`).
3. Bring A online and sync, then bring B online and sync.
4. Check that B shows "Conflict requires review", that both versions are offered, and that
   nothing was lost. Resolve the conflict, sync both devices, and check that they agree.

Record: the states shown, the chosen resolution, the final revision, and pass or fail. Use a
throwaway note, not one worth keeping.

**(d) Isolation between accounts**
1. In a separate browser profile, sign in with a second GitHub account.
2. Check that it sees none of the first account's progress.
3. In the Supabase table editor, check that the two accounts' `progress` rows have different
   `user_id` values, one row per account.
4. Check that a request with the publishable key alone, without signing in, is refused (the
   `anon` role has no privileges on these tables).

Record: pass or fail for each check. Do not copy user ids or e-mail addresses into notes,
issues or chats.

**(e) The Code Lab with sync on**
1. On a device with sync on, open the Code Lab.
2. Run one Python exercise and one SQL exercise.
3. Check that both run and give their normal results, and that the sync state is unchanged.

That learner code cannot reach the project is tested by the isolation probe on every push, with
sync configured in the build (`tests/e2e/isolation.spec.ts`, CI cloud job).

Record: the two exercise ids, pass or fail.

**(f) Sign-out, backups, restore and reset: test account only**

Do this only with the second (test) account from (d), never with the real account.
1. Sign out. Record what the Cloud sync card shows, then sign in again.
2. Open the backup list and record how many backups it shows.
3. Preview a backup, then restore it. Check that a new backup was taken first (the list grows,
   up to its limit of 7), and record the revision before and after.
4. Reset the test account's cloud progress. Check that the epoch increments, and that another
   device signed in to the test account stops automatic sync and offers its three choices.

Record: the backup count, the revisions and epochs before and after, and pass or fail.

**Afterwards.** The remaining production security acceptance checks in `docs/PART6_1_REPORT.md`
("Production acceptance requirements") also apply, among them account deletion and
authentication expiry. Only after the whole checklist passes may the site be described as
having working cloud sync.

## Turning it off

- **Stop offering sync:** delete the two repository variables and push. The site becomes
  local-only again. Learners keep their local progress; the cloud data stays until deleted.
- **Delete the data:** learners can delete their own cloud data or account from Settings. The
  owner can delete the Supabase project.

## Checking these facts again

The provider facts behind this guide were gathered on 2026-12-11 (`docs/PART6_1_PLAN.md`). They
include plan limits, key formats, the PKCE flow, the redirect rules and the regions. Check them
against the provider's current documentation before relying on them.
