# Supabase: optional cloud sync (Part 6.1)

This folder defines the database behind the optional cloud sync, in version-controlled form:

| Path | Contents |
| --- | --- |
| `migrations/` | Schema, row-level security, functions and triggers |
| `tests/database/` | pgTAP tests |
| `config.jsonc` | Configuration of the **local** development stack only |
| `functions/` | The Academy MCP server, local development only (`docs/MCP_SETUP.md`) |

The design is in `docs/SYNC_ARCHITECTURE.md` and the threat model in `docs/SYNC_THREAT_MODEL.md`.
Production setup, which the owner performs, is in `docs/CLOUD_SYNC_SETUP.md`.

## Local stack

The local stack needs Docker. The CLI is a dev dependency, so `npx supabase` uses the pinned
version.

```sh
npx supabase gen signing-key --algorithm ES256  # once per machine: supabase/signing_keys.json (gitignored)
npx supabase start      # starts the local stack and applies migrations/
npx supabase test db    # pgTAP: RLS, privileges, compare-and-swap, backups, deletion
npm run test:cloud      # the public API with synthetic users (refuses non-local URLs)
npx supabase db reset   # re-applies the migrations to an empty database
npx supabase stop       # stops the local stack (add --no-backup to discard its data)
```

**Never run `supabase config push` against the production project.** `config.jsonc` is for the local stack only:
pushing it would enable the OAuth server, the custom access token hook and the localhost redirect URLs in
production (Part 8.1, P8.1.1). Production auth settings are made by the owner in the dashboard.

The keys printed by `npx supabase status` are the CLI's fixed demonstration keys for a local
stack. They are not secrets and do not work against any hosted project. Tests create synthetic
users through the local admin API. They never use real learner data, and they never contact a
hosted project.
