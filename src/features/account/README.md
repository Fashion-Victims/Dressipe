# Block A · Access, profile and try-on — contract kit v1.1 (US-00.8, #84)

Public ports, fixtures, doubles and isolated tests for `profiles` and `tryons`. Screens depend only
on the ports, so the fixture mock and the real Supabase adapter are interchangeable.

## Structure

| File                               | Role                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `src/contracts/account/index.ts`   | `ProfileRef`, `CityRef`, `Consent`, `Session`, `Result<T>`, validation               |
| `src/contracts/account/ports.ts`   | `AccountPort`, `publishAccountPort` / `consumePublicAccount`, C's `GeocodingPort`    |
| `src/contracts/tryon/index.ts`     | `TryonRequest`, `TryonRef`, `canTryOn`, `toSaveLookRequest`                          |
| `src/contracts/tryon/ports.ts`     | `TryonPort`, publish/consume, B/C/D lookup ports                                     |
| `src/features/account/fixtures.ts` | `demo-user-001`, complete/empty profiles, cities, loading/empty/error/success states |
| `src/features/account/doubles.ts`  | Double of C's `searchCities`                                                         |
| `src/features/account/mock.ts`     | In-memory `AccountPort` (`success`, `empty`, `error` scenarios)                      |
| `src/features/account/http.ts`     | Shared Supabase HTTP client and error mapping                                        |
| `src/features/account/api.ts`      | Real adapter: GoTrue, `profiles`, `body-photos`, `delete-account`                    |
| `src/features/account/runtime.ts`  | Fixture/live switch and `onSessionChange` for other domains                          |
| `src/features/tryon/fixtures.ts`   | `demo-outfit-001`, `demo-garment-top-001`, `demo-garment-bottom-001`, try-on states  |
| `src/features/tryon/doubles.ts`    | Doubles of B `getGarment`, C `getOutfit`, D `/lookbook/save` receiver                |
| `src/features/tryon/mock.ts`       | Fake provider: polling, rejection, outage, credits; zero AI calls                    |
| `src/features/tryon/api.ts`        | Real adapter: `POST /functions/v1/tryon` with `Idempotency-Key`, `tryons` reads      |
| `assets/account`, `assets/tryon`   | Synthetic silhouettes (no real person) for fixture mode                              |

## Run it (no credentials, no network)

```sh
npm run test:domain-a     # contract, producer/consumer scenarios, real adapters with fake fetch
npm run test:contracts    # shared manifest 1.1 reference
npm run typecheck && npm run lint
```

Node.js 24+. Fixture mode is the default in the app; nothing calls Supabase or Clothsy.

## Live mode

```sh
EXPO_PUBLIC_ACCOUNT_MODE=live
EXPO_PUBLIC_TRYON_MODE=live
EXPO_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Other domains receive the verified session through `onSessionChange(listener)`, for example
`onSessionChange((s) => configureWardrobeSession(s ?? undefined))`. They never pass a `userId`.

## Rules the kit enforces

- `updateProfile` accepts only `styleTags`, `city`, `consent`; `userId` and `bodyPhotoPath` are
  server-controlled.
- Body photo: 18+ consent of version `CONSENT_VERSION` first; JPG/PNG/WebP up to 4 MB; stored at
  `body-photos/<userId>/…`; an orphan upload is rolled back if the profile update fails.
- `/tryon/[id]` receives an `outfitId`. `TryonRequest` is `{outfitId?, garmentIds}` (1–4, unique);
  consent, body photo, ownership, `tryonable` and credits are checked server-side.
- A retried try-on reuses its `Idempotency-Key`; a new action gets a new one.
- v1 consumers keep `bodyPhotoPath` / `imagePath`; v1.1 adds `bodyPhotoAsset` / `asset`.

## What these tests do not prove

They do not prove RLS, real authentication, storage policies, transactions or a real Clothsy call.
Those are covered by #11, #15, #18, #21, #22 and #72 with their own adapters, by the domain quality
task #90, and by real cross-domain checks registered in #83.

Column names (`profiles.city`, `profiles.consent` as JSON) live only in `mapProfileRow` /
`toProfileRow` and `mapTryonRow`; adjust there if the migrations in #6/#15 differ.
