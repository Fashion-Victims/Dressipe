# `tryon` Edge Function (US-12, #21/#22)

Virtual try-on with [Clothsy](https://clothsyai.fabricvton.com/docs/api/): one person photo
plus one garment per provider call. The handler lives in `_shared/a-tryon-handler.mjs`, the
Clothsy client and the mock in `_shared/a-tryon-clothsy.mjs`.

| Call                                                                       | What it does                                                                                                                                                                                                                |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /functions/v1/tryon` `{ outfitId?, garmentIds }` + `Idempotency-Key` | Checks session, consent, body photo, outfit/garment ownership and `tryonable`; reserves credits atomically with `public.a_start_tryons`; uploads the body photo and each garment to Clothsy and starts one job per garment. |
| `GET /functions/v1/tryon?id=<tryonId>`                                     | Polls one job (the app calls it every ~2.5 s), copies the result to `tryon-images/<user>/<id>.<ext>` and updates the row.                                                                                                   |

Responses: `{ ok: true, tryons: [...] }`, `{ ok: true, tryon: {...} }` or
`{ ok: false, error: { code, message, retryable } }`.

## Saving credits

- **Mock by default.** Clothsy is only called with `A_TRYON_PROVIDER=clothsy` **and**
  `A_CLOTHSY_API_KEY`. The mock returns the body photo as the result after ~4 s; garments whose
  image path contains `reject` end as `GARMENT_REJECTED`.
- Tests and CI never call Clothsy (fake `fetch`).
- The same `Idempotency-Key` never creates a second job; a ready result for the same garment and
  body photo is reused.
- Hard cap of 90 real try-ons in SQL, plus `A_TRYON_LIVE_LIMIT` (team) and
  `A_TRYON_USER_LIMIT` (per user, default 10). Rejected or failed jobs do not count: Clothsy
  refunds them.

## Secrets

`supabase/functions/.env` locally (git-ignored), `supabase secrets set` when hosted:

```
A_TRYON_PROVIDER=mock          # or clothsy
A_CLOTHSY_API_KEY=clothsy_live_...   # never in the app or in EXPO_PUBLIC_*
A_TRYON_LIVE_LIMIT=90
A_TRYON_USER_LIMIT=10
A_ALLOWED_ORIGINS=http://localhost:8081
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` come from the platform.

## Rules kept

- The app can only read its own `tryons` rows; only this function writes them.
- Clothsy deletes results after 24 h. If our copy fails, the app gets `preview_url` and
  `expires_at` and sees a warning; every poll retries the copy. After 24 h the try-on ends as
  `EXPIRED`.
- 429/5xx from Clothsy are retried with the same key (1/2/4 s); 4xx are not. A job not started
  or not finished after 3 minutes ends as `TIMEOUT` (retryable from the app).
- Logs never contain image URLs, images or keys.

## Local test (no credits)

```bash
npm run db:start
npx supabase migration up --local
npx supabase functions serve tryon
```

Then run the app with `EXPO_PUBLIC_TRYON_MODE=live`. Tests: `npm run test:domain-a`
(`tryonFunction.test.mjs`) and `npm run test:rls` (`a_tryons_rls.test.sql`).
