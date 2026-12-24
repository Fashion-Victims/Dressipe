# Dressipe

Sustainable wardrobe app: list what you already own, get outfit ideas and try garments on virtually
with Clothsy. Built with Expo (React Native + TypeScript), Expo Router, NativeWind and Supabase.

> Hackathon work in progress. The wardrobe and garment flow (screens 5–8) runs end-to-end in demo
> mode; other domains are landing through the shared contracts. No real keys or credits are
> required to install, run the demo or execute the automated tests.

## Requirements

- Node.js 24 (the CI version).
- Expo Go (SDK 58) for mobile, or a modern browser for web.

## Quick start

```bash
npm ci
npm start            # scan the QR code with Expo Go
npm run web          # open the app in the browser
```

Quality commands:

```bash
npm run lint
npm run typecheck
npm run test:contracts   # executable 1.1 reference contracts
npm run test:ui          # design tokens, contrast, base components
npm run test:domain-b    # wardrobe/garment contracts, adapters and states
npm run test:domain-d    # inspiration, matching, lookbook and database isolation
npm run test:kit         # pure wardrobe kit (fast subset)
npm run check:project    # project snapshot consistency
npm run build:web        # static web export smoke test
```

## Local Supabase backend

Docker is required for the shared local stack. It applies every domain migration plus a
read-only demo seed, and includes pgTAP isolation tests for two users and storage. See
[`supabase/README.md`](supabase/README.md).

```bash
npm run db:start     # local API, Studio and Mailpit
npm run db:reset     # migrations + read-only demo seed
npm run test:rls     # pgTAP isolation tests
npm run db:lint      # schema/PLpgSQL errors
```

The app still uses fixtures by default; no shared credentials or AI credits are needed.
The demo account is local only (`demo@dressipe.local` / `dressipe-demo`) and read-only.

## Demo mode (default)

With no environment variables, the app uses local fixtures: a demo user (`demo-user-001`), sample
garments, generated garment images and example wear history. Search, filters, add/crop/compress,
AI-style tags, detail and immutable usage are simulated locally. No network, Supabase, AI credits or
third-party sessions are needed.

The same fixtures are exposed as a pure Node-friendly kit:

```ts
import { createFixtureWardrobe } from '@/features/wardrobe/kit';

const wardrobe = createFixtureWardrobe({ scenario: 'success' }); // | 'empty' | 'error' | 'loading'
const tops = await wardrobe.listGarments({ category: 'top' });
const usage = await wardrobe.getGarmentUsage('demo-garment-top-001'); // 5 immutable wears
```

## Live services (optional)

The wardrobe domain can talk to Supabase through its own adapter. Copy `.env.example` and set:

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_WARDROBE_MODE` | `fixture` (default) or `live`. |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL (HTTPS). |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public/publishable key. |

Authentication belongs to domain A. It injects the verified session with
`configureWardrobeSession({ userId, accessToken })` and refreshes or clears it on logout. The adapter
reads `garments` and `wear_event_items` through PostgREST, signs private `garment-images` on demand
and never trusts a client-supplied `userId`.

The `tag-garment` Edge Function (domain B) labels a garment from a private image. Server-side
variables (never public): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, optional `B_AI_API_KEY`,
`B_AI_MODEL`, `B_AI_BASE_URL` and `B_ALLOWED_ORIGINS`. Without an AI key the function responds with
`AI_NOT_CONFIGURED` and the app falls back to the manual form.

## Contract map (v1.1)

The public agreement lives in [contracts/manifest.json](contracts/manifest.json) and the
[integration specification](docs/project/quality/CONTRACTS.md); the full data agreement is issue
[#1](https://github.com/Fashion-Victims/Dressipe/issues/1). Highlights:

| Area | Owner | Data |
| --- | --- | --- |
| A | account | `profiles`, `tryons`, `body-photos`, `tryon-images` |
| B | wardrobe | `garments`, `garment-images` |
| C | outfits | `outfits`, `outfit_items`, `wear_events`, `wear_event_items` |
| D | inspiration | `inspirations`, `looks`, inspiration/look images |

Routes: `/garments/[id]`, `/outfits/[id]`, `/tryon/[id]` (id = outfitId), `/lookbook/save`,
`/auth/callback`, `/auth/reset-password`.

Cross-domain calls use `Result<T> = { ok: true, data } | { ok: false, error: { code, message,
retryable } }`. Wear history is immutable: garment usage is derived from `wear_events` /
`wear_event_items`, never from the current outfit composition.

Executable references: [contracts reference](contracts/reference.mjs) and
[their tests](tests/contracts/reference.test.mjs).

## Architecture

- `src/app/`: Expo Router routes. `(tabs)/` holds the tab screens; `garments/`, `outfits/`, etc. hold
  the detail and flow screens.
- `src/contracts/`: public domain contracts and ports (wardrobe, lookbook, …).
- `src/features/wardrobe/`: wardrobe screens, hooks, fixture kit, Supabase adapter, image pipeline
  and the AI tagging UI. See the [module notes](src/features/wardrobe/README.md).
- `src/ui/`: shared accessible tokens and base components. See the [UI notes](src/ui/README.md).
- `supabase/functions/tag-garment/`: Edge Function with an injectable vision provider and strict
  JSON validation.
- `docs/project/`: plan, quality criteria and the [domain B evidence](docs/project/evidence/domain-b/REVIEW.md).
- `assets/wardrobe/`: generated garment illustrations used by the demo fixtures.

## Useful flows

1. **Wardrobe** (`/wardrobe`): grid, search, category/colour/season filters, empty/loading/error and
   no-results states.
2. **Add garment** (`/garments/new`): camera or gallery, basic crop, JPEG compression under 4 MB,
   idempotent upload, pending garment and analysing screen.
3. **Review tags** (`/garments/[id]/tags`): AI suggestion with the “Made with AI” badge, editable
   tags and a manual fallback if the AI fails.
4. **Garment detail** (`/garments/[id]`): photo, tags, immutable wear count, outfits worn with the
   piece, edit, archive and confirmed delete.

## Clothsy integration

Try-on is owned by domain A and is invoked server-side so the provider never needs a public body
photo. The app sends the authenticated user and selected garment IDs; the backend resolves owned,
consented images and calls Clothsy, storing results in the private `tryon-images` bucket. Tests and
CI never call Clothsy and require no credits. Provider reference:
[Clothsy API](https://clothsyai.fabricvton.com/docs/api/).

The try-on schema and Edge Function are deployed. Domain A validated the provider locally;
the hosted provider key and real-image journey still need validation. In live account mode,
the app shares A's session with wardrobe and lookbook, including refresh and logout.

## Known limitations

- Unit tests use fixtures and simulated providers. Separate PostgreSQL tests and the
  [hosted integration check](docs/project/quality/INTEGRATION.md) verify RLS, authenticated storage,
  transactions, try-on rows and account deletion with temporary users. Hosted AI/Clothsy and the complete UI
  journey remain pending.
- Mobile camera/crop and screen-reader audits are still manual tasks on a device.
- Mock data is illustrative and does not represent real user observations.

## Assets and license

- Garment illustrations in `assets/wardrobe/` were generated by the team for this demo.
- Lato in `assets/fonts/` is under the [SIL Open Font License](assets/fonts/Lato-OFL.txt).
- App icons and splash assets come from the Expo project template.
- The [official Stitch HTML export](stitch_dressipe_sustainable_wardrobe_app/README.md) is included
  as design reference. Its remote images/fonts are not bundled app assets.
- No public license is declared for this hackathon repository. Bundled dependencies keep their own
  licenses.

## References

- [Stitch prototype](https://stitch.google.com/projects/7502021487195168571)
- [HackTheFashion Global’26](https://hackthefashion-global-26.devpost.com/) · [rules](https://hackthefashion-global-26.devpost.com/rules)
- [Project plan and issue snapshot](docs/project/README.md) · [quality criteria](docs/project/quality/README.md)
- [Live GitHub Projects board](https://github.com/orgs/Fashion-Victims/projects/1)

## Branches

- `main`: stable, release-ready code.
- `dev`: integration branch. Open pull requests against `dev`.

## Inspiration and Lookbook (domain D)

[Domain D](docs/domain-d/README.md) implements Inspiration, Your version and Lookbook with a
labelled offline demo, authenticated backend adapters and PostgreSQL/security tests. Open
`/inspiration` to explore its isolated flow. [Preview and release instructions](docs/domain-d/RELEASE.md)
cover Expo builds, backend integration and outstanding device checks. See the
[validation evidence](docs/domain-d/VALIDATION.md) for verified scope and remaining work.

The initial project plan allocates 52 estimated hours per participant across 70 subtasks; US-00.1 and
US-00.2 remain outside that total. Each participant updates her own Projects cards and links evidence.
