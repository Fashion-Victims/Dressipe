# Live verification

## Team integration check (14 December)

`node scripts/verify-hosted-integration.mjs --hosted-dressipe` provides the verified team workflow:
it checks the personal CLI identity, creates two disposable accounts in the fixed Dressipe project,
exercises the A/B/C/D circuit and deployed functions, and removes its own users/images afterwards.
It also verifies nested-image account deletion and preserves the other account's data. No email,
personal photo or AI credit is used. Privileged credentials stay in memory, outside `.env.local`.
The report is saved to `integration-evidence/hosted.json` (ignored by Git).

See [the recorded result](../docs/project/evidence/integration/hosted-2026-12-14.json).
The complete UI journey and real AI/Clothsy remain separate integration work in #83.

## Verification with existing disposable accounts

`scripts/verify-supabase.mjs` checks the real project once the migrations are applied. It is
**read-only by default**; writes need an explicit opt-in and it cleans up the rows/objects it creates.

> Use a test project or disposable accounts. Do not run write checks against production data.
>
> For a local, reproducible alternative without shared credentials, run `npm run test:rls`.
> It applies the migrations and seed to the local stack and runs the two-user RLS/storage
> pgTAP suite.

## 1. Prepare two test users

Create two email/password users in Supabase Auth (for example `qa-a@example.com` and
`qa-b@example.com`). The profile trigger should create their `profiles` rows automatically.

Add the public project settings (if not already there) and the test credentials to `.env.local`
(git-ignored; the script loads `.env` first and `.env.local` second). Do **not** put
`SUPABASE_SECRET_KEY`/service_role here.

```sh
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable/anon key>
SUPABASE_TEST_EMAIL_A=qa-a@example.com
SUPABASE_TEST_PASSWORD_A=<password-a>
SUPABASE_TEST_EMAIL_B=qa-b@example.com
SUPABASE_TEST_PASSWORD_B=<password-b>
```

Never put the `service_role` key in `.env.local`, the bundle or the repository.

## 2. Run

```sh
npm run verify:supabase                                  # read-only
VERIFY_ALLOW_WRITES=1 npm run verify:supabase           # + garment/storage/looks writes
VERIFY_ALLOW_WRITES=1 VERIFY_WRITE_HISTORY=1 npm run verify:supabase  # + outfit/wear history
```

## What it checks

| Area              | Checks                                                                                                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth              | Both test users sign in; distinct identities.                                                                                                                                                                         |
| Profiles          | A profile row exists for both after sign-up (trigger).                                                                                                                                                                |
| RLS reads         | `garments`, `outfits` and `looks` can be listed by each user without errors.                                                                                                                                          |
| Storage           | Upload/sign in `garment-images`; B cannot sign A's object; cleanup.                                                                                                                                                   |
| Garments (writes) | A creates a garment; B cannot read, edit or delete it; cleanup.                                                                                                                                                       |
| Looks (writes)    | `d_save_look` is idempotent, rejects a changed payload under the same key, B cannot read A's look; cleanup.                                                                                                           |
| History (opt-in)  | Outfits + `c_mark_outfit_worn`: retry is idempotent, same key with another outfit conflicts, `worn_count` reflects events, B cannot read A's outfit. Outfits are deleted; **wear events remain immutable** by design. |

## Notes

- The script prints `PASS/FAIL/SKIP` and exits non-zero on failures.
- Tokens and image bytes are never logged.
- If email confirmation is enabled, use users that are already confirmed for the test.
- This complements `npm run test:domain-a` / `test:domain-b` (which use fakes); it does not replace a
  manual UI pass in Expo Go or the two-user checks planned in #83.

La ampliación del 16 de diciembre verifica las RPC c_save_outfit/c_replace_garment, el historial
inmutable, filas tryons de dos usuarias, guardado de su imagen mediante el puente de sesión
A/B/C/D y borrado aislado. Las filas de prueba llevan live=false y no se inician trabajos Clothsy,
aunque se añada una clave durante la ejecución. El flujo UI separado se comprueba en el job
Live session handoff in browser con API interceptada; no equivale a usar Clothsy real.
