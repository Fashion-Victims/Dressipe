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

Optional, to put the dot of the result screen on the tried garment (#90): the same vision
secrets as `check-body-photo` (`A_AI_API_KEY`, `A_AI_MODEL`, `A_AI_BASE_URL`). After a ready
try-on, one low-detail vision call returns the garment centre and stores it in
`tryons.garment_x/garment_y` (migration `20261220130000_a_tryons_garment_point.sql`). Without
the key, or if the call fails, the try-on is still ready and the app uses an approximate position
per category.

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

## Live test notes (16/12/2026, 5 credits)

Real Clothsy calls against the local stack, one person photo + one garment each:

| Category  | Result | Notes                                                                              |
| --------- | ------ | ---------------------------------------------------------------------------------- |
| top       | ok     | Loose fit even when the real garment is tight: the cut and size are approximate.   |
| bottom    | ok     | Only with a product photo. A photo of someone wearing the jeans moved their shoes. |
| outerwear | ok     | Product photo of an overshirt over a long leather jacket.                          |
| dress     | ok     | After changing the person photo (a swimsuit photo got `PERSON_PHOTO_REJECTED`).    |

- **Garment photo:** the garment alone, flat or on a hanger, plain background. A photo of a person
  wearing it confuses the engine (it took the shoes instead of the trousers).
- **Person photo:** our `check-body-photo` accepted a swimsuit photo that Clothsy rejected
  (`PERSON_PHOTO_REJECTED`, no credit used). Mirror selfies with a jacket still worked.
- **Cut and size:** Clothsy has no fit or size field; only `title` helps. Results show
  «Imagen orientativa creada con IA: el corte y la talla pueden variar».
- **Shoes:** not tested on purpose, but in the bad trousers test Clothsy replaced the person's
  sneakers with the shoes in the garment photo, so it can render footwear. Shoes, bags and
  accessories stay blocked by the US-12 acceptance criterion; enabling them is a team decision
  for after the MVP (`NON_TRYON_CATEGORIES` in `src/contracts/tryon/index.ts` plus a hotspot).
- **Errors:** Clothsy sends `{ "error": "text", "code": "PERSON_PHOTO_REJECTED" }`; rejected and
  failed starts use no credits.
