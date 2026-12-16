# Supabase setup

This folder holds the database migrations, local Supabase configuration, demo seed, pgTAP
tests and Edge Functions. The app runs in demo mode without Supabase; these steps enable
real persistence for accounts, garments, outfits and looks.

## Local stack

Requirements:

- Node.js 24 (the CI version).
- Docker Desktop running.
- The Supabase CLI is a `devDependency`; use `npx`/`npm run`, no global install needed.

```sh
npm ci
npm run db:start      # first run downloads the containers
npm run db:reset      # migrations + read-only demo seed
npm run db:stop       # stop without deleting data
```

`npm run db:start` prints the API URL and keys. To print them again:

```sh
npx supabase status -o env
```

| Service              | Local URL                                                 |
| -------------------- | --------------------------------------------------------- |
| API / PostgREST      | `http://127.0.0.1:54321`                                  |
| Studio               | `http://127.0.0.1:54323`                                  |
| Mailpit (test email) | `http://127.0.0.1:54324`                                  |
| Postgres             | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |

Copy the public values into `.env.local` (git-ignored):

```sh
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable/anon key from `npx supabase status`>
```

`supabase/config.jsonc` sets `project_id = "dressipe"`, Expo ports/redirects and
`api.auto_expose_new_tables = false`. New tables therefore need explicit grants; the base
grants for A/B live in `20261210130500_shared_api_grants.sql`.

## Demo account

`supabase/seed.sql` creates a local, read-only demo account:

| Field    | Value                                  |
| -------- | -------------------------------------- |
| User id  | `00000000-0000-4000-8000-000000000001` |
| Email    | `demo@dressipe.local`                  |
| Password | `dressipe-demo`                        |

- `anon` can only **read** demo outfits, items, wear history and storage objects.
- The authenticated demo account can read the same rows, but cannot create, edit or delete
  them: `dressipe_demo_assets_*` and `demo_readonly_*` are `RESTRICTIVE` policies, and
  `c_mark_outfit_worn` raises `DEMO_READ_ONLY`.
- `npm run db:reset` restores the complete demo state. No visitor can destroy shared demo
  data because anonymous writes and demo-user writes are both denied.

This account and password are local fixtures only. Never reuse them in a hosted project.

## Migrations

Migrations run in filename order and are owned by one block each. Do not edit an applied
migration; add a new one.

| Migration                                   | Owner  | Contents                                                                                         |
| ------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| `20261210120000_a_profiles.sql`             | A      | `profiles`, own-row RLS, `handle_new_user` trigger                                               |
| `20261210121000_b_garments.sql`             | B      | `garments` and own-row RLS                                                                       |
| `20261210122000_a_b_storage.sql`            | A/B    | `garment-images`, `body-photos`, `tryon-images`                                                  |
| `20261210123000_c_outfits_history.sql`      | C      | `outfits`, `outfit_items`, immutable `wear_events`/`wear_event_items`, `c_mark_outfit_worn`      |
| `20261210124000_d_inspiration_lookbook.sql` | D      | `inspirations`, `looks`, `d_save_look`, inspiration/look buckets                                 |
| `20261210130000_shared_demo_helpers.sql`    | shared | `demo_user_id()`, `is_demo_user()`, `is_demo_path()`                                             |
| `20261210130500_shared_api_grants.sql`      | shared | Explicit grants for A/B tables and `service_role`                                                |
| `20261210131000_shared_demo_storage.sql`    | shared | Demo read policy and read-only guard for all buckets                                             |
| `20261210132000_c_demo_readonly.sql`        | C      | Anonymous demo read and read-only guard for C + RPC                                              |
| `20261210140000_d_demo_readonly.sql`        | D      | Read-only demo policies and RPC guard                                                           |
| `20261211100000_a_profiles_demo_readonly.sql` | A    | Read-only demo profile policy                                                                   |
| `20261211110000_a_profiles_favorite_colors.sql` | A  | Favourite colours with bounded-array validation                                                 |
| `20261214120000_a_tryons.sql`               | A      | `tryons` (read-only for the app), `a_start_tryons` with idempotency, reuse and the 90-credit cap |
| `20261216120000_c_atomic_outfit_writes.sql` | C      | Atomic outfit save/replacement RPCs                                                             |

Convention:

```
supabase/migrations/<YYYYMMDDHHMMSS>_<shared|a|b|c|d>_<slug>.sql
```

- One unique, increasing timestamp per file; never rewrite an applied migration.
- One block per file. Do not create or alter another block's tables.
- Cross-domain identifiers are opaque UUIDs where the contract requires it. Current
  integration: `outfit_items.garment_id` references B's `garments`, while
  `wear_events.outfit_id` and `wear_event_items.garment_id` intentionally have no FK so
  history survives outfit/garment edits.
- Enable RLS on every exposed table, add policies for owner isolation and explicit grants
  (`auto_expose_new_tables = false`).
- Add a `supabase/tests/<block>_<topic>_rls.test.sql` with two users and success/failure
  cases. Start from `supabase/templates/migration.sql`.

Create and validate a new migration:

```sh
npx supabase migration new c_add_something
# verify the filename is <timestamp>_c_add_something.sql
npm run check:migrations
```

`npm run check:migrations` validates filenames, timestamps, ownership, RLS, demo policies,
buckets, seed consistency and config.

## Ownership and storage

| Block | Tables                                                       | Buckets                             |
| ----- | ------------------------------------------------------------ | ----------------------------------- |
| A     | `profiles`, `tryons`                                         | `body-photos`, `tryon-images`       |
| B     | `garments`                                                   | `garment-images`                    |
| C     | `outfits`, `outfit_items`, `wear_events`, `wear_event_items` | —                                   |
| D     | `inspirations`, `looks`                                      | `inspiration-images`, `look-images` |

All five buckets are private with JPEG/PNG/WebP only:

| Bucket               | Limit |
| -------------------- | ----- |
| `body-photos`        | 4 MiB |
| `tryon-images`       | 5 MiB |
| `garment-images`     | 4 MiB |
| `inspiration-images` | 4 MiB |
| `look-images`        | 4 MiB |

Base policy: each user writes only under `<auth.uid()>/...`. Anonymous visitors read only
the demo folder `<demo-user-id>/...`. The demo account cannot write to any bucket.

Wear history is immutable: `wear_events` and `wear_event_items` have no `UPDATE`/`DELETE`
grants, and the only write path is the transactional `c_mark_outfit_worn` RPC. Account
deletion cascades database rows; deleting storage objects remains #72's responsibility.

## Tests

```sh
npm run test:rls        # db reset + pgTAP
npm run db:lint         # schema/PLpgSQL errors
npm run check:migrations
npm run test:contracts
npm run test:domain-a
npm run test:domain-b
npm run test:ui
```

`npm run test:rls` resets the local database and runs the pgTAP assertions:

- `supabase/tests/c_outfits_rls.test.sql` (58): two users, cross-tenant reads/writes,
  idempotency, RPC conflicts, immutable history after outfit deletion, anonymous demo
  reads, demo read-only and account-deletion cascade.
- `supabase/tests/shared_storage_rls.test.sql` (27): all five buckets, cross-folder access,
  anonymous demo reads and demo read-only writes.

Each file uses `begin`, `select plan(n)`, `set local role ...`,
`set_config('request.jwt.claims', ...)` and `rollback`, so no fixture data survives.

Automated tests do not replace the two-real-user checks planned in #83.

## Hosted project

```sh
npx supabase link --project-ref <project-ref>
npx supabase db push     # migrations only; never the local seed
```

Hosted settings:

- Email/password is the supported method. With **Confirm email** enabled the app shows
  “Revisa tu correo” after sign-up; with it disabled the session is returned immediately.
- Add the web and deep-link URLs (`/auth/callback`, `/auth/reset-password`) to Auth → URL
  Configuration when #12 lands.
- Create a demo user manually if the live “Probar la cuenta demo” button must work. The
  local `demo@dressipe.local` account is not pushed by `db push`.
- Optional Edge Function secrets:

```sh
supabase secrets set B_AI_API_KEY=<provider-key> B_AI_MODEL=gpt-4o-mini B_ALLOWED_ORIGINS=https://your-app
supabase functions deploy tag-garment
supabase functions deploy analyze-pin
supabase functions deploy delete-account
supabase functions deploy tryon   # mock until A_TRYON_PROVIDER=clothsy (see functions/tryon/README.md)
```

`B_AI_API_KEY` is optional: without it the functions return `AI_NOT_CONFIGURED` and the UI
offers the manual/capture fallback. Tests never call a real provider.

For a live check against a hosted project (two test users, RLS/storage/RPCs), see
[VERIFY.md](VERIFY.md) and run `npm run verify:supabase`.

## Troubleshooting

- **Docker does not respond**: start Docker Desktop and retry `npm run db:start`.
- **Ports in use**: another Supabase stack is running; `npm run db:stop` or change
  `supabase/config.jsonc`.
- **Migrations out of sync**: `npm run db:reset` recreates the local database.
- **Config changes not applied**: `npm run db:stop && npm run db:start`.
- **401/403 on a table despite RLS**: check the explicit grants; `auto_expose_new_tables`
  is intentionally `false`.
