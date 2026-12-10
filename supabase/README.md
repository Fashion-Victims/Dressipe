# Supabase setup

This folder holds the database migrations and Edge Functions. The app runs in demo mode without
Supabase; these steps enable real persistence for accounts, garments and (later) outfits/looks.

## 1. Create the project and copy public settings

Create a project in the Supabase organization. Then create a local `.env.local` (git-ignored) with the
**public** values only:

```sh
EXPO_PUBLIC_ACCOUNT_MODE=live
EXPO_PUBLIC_WARDROBE_MODE=live
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable/anon key>
```

Never put the `service_role` key in `EXPO_PUBLIC_*`, the app bundle or the repository. Server-only
values belong in Edge Function secrets (see below).

## 2. Apply migrations

Migrations in `supabase/migrations/` (run in filename order):

1. `20261210120000_a_profiles.sql` — `profiles`, own-row RLS and the trigger that creates a profile
   when an Auth user signs up.
2. `20261210121000_b_garments.sql` — `garments`, own-row RLS and `updated_at` trigger.
3. `20261210122000_a_b_storage.sql` — private buckets `garment-images`, `body-photos`,
   `tryon-images` with per-user prefix policies and size/MIME limits.

With the Supabase CLI:

```sh
supabase link --project-ref <project-ref>
supabase db push
```

Alternatively paste each file in the SQL editor, in order.

## 3. Auth settings

- Email/password is the supported method. With **Confirm email** enabled the app shows “Revisa tu
  correo” after sign-up; with it disabled the session is returned immediately.
- For recovery/callback URLs (`/auth/callback`, `/auth/reset-password`, #12) add the web and deep-link
  URLs to Auth → URL Configuration when #12 lands.
- Create a demo user `demo@dressipe.app` / `demo1234` in Auth if you want the live “Probar la cuenta
  demo” button to work. The profile trigger fills `profiles`; a demo wardrobe can be imported from
  `docs/project/evidence/domain-b/demo-garments.seed.json`.

## 4. Edge Function secrets

```sh
supabase secrets set B_AI_API_KEY=<provider-key> B_AI_MODEL=gpt-4o-mini B_ALLOWED_ORIGINS=https://your-app
supabase functions deploy tag-garment
supabase functions deploy analyze-pin
```

`B_AI_API_KEY` is optional: without it the functions return `AI_NOT_CONFIGURED` and the UI offers the
manual/capture fallback. Tests never call a real provider.

## 5. Scope and ownership

Included here: **A** (`profiles`, body/try-on buckets) and **B** (`garments`, `garment-images`).
Still required for the full circuit (owned by other blocks):

- **C**: `outfits`, `outfit_items`, `wear_events`, `wear_event_items` and their RLS.
- **D**: `inspirations`, `looks`, `inspiration-images`, `look-images` and their RLS.

Add those migrations before expecting outfit/history/look persistence. The app adapters already use
the v1.1 contract, so no screen change is required.

## 6. Data and security checks

- RLS is enabled on `profiles` and `garments`; users only read/write their own rows (`auth.uid()`).
- Storage objects are private and scoped by the first path segment (`<userId>/...`).
- The client signs private URLs on demand; it never stores a public image URL as identity.
- Automated tests use fakes and do not prove live RLS/auth/transactions: verify with two real users
  during the #83 integration milestones.

```sh
npm run test:domain-a
npm run test:domain-b
```
