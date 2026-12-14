# analyze-pin Edge Function

Owner: Fabiana (domain D), issue [#59](https://github.com/Fashion-Victims/Dressipe/issues/59).
The initial implementation by Elena in PRs #107/#108 is retained and extended; the old
`b-analyze-pin-*` module paths re-export the D implementation for compatibility.

Vision → garments in a look. Returns validated inspiration pieces for the inspiration flow
(US-13). It does **not** persist data or fetch a Pinterest page; D owns the screen, persistence and
the safe og:image import (#58, #60).

## Request

`POST /functions/v1/analyze-pin` with `Authorization: Bearer <session>` and exactly one of:

```json
{ "image": { "base64": "<bytes>", "mimeType": "image/jpeg" } }
```

```json
{ "url": "https://example.com/look.jpg" }
```

- Preferred: send downloaded bytes (`image`). The UI can capture a screenshot if a link has no
  usable image.
- `url` must point directly to a public HTTPS image. The server verifies DNS destinations,
  pins the TLS connection to the checked address, rechecks redirects, bounds the download and
  validates image signatures/MIME. Only validated bytes reach the vision provider.
- HTML/Pinterest page extraction remains in domain D's import flow (#60). If a direct URL
  cannot provide a supported image, upload a screenshot.
- Limits: JPG/PNG/WebP, canonical base64 without a data-URL prefix, decoded size ≤ 6 MB,
  max 12 pieces. The streaming JSON body is capped at 8 MiB + 64 KiB even without Content-Length.
- The persistent `domain-d` inspiration flow keeps its separate 4 MB JPG/PNG storage limit.
  Both entrypoints use the same validated vision provider and prompt.

## Response

```json
{
  "ok": true,
  "data": {
    "pieces": [
      {
        "category": "top",
        "colors": ["blanco"],
        "description": "Camiseta blanca de corte relajado"
      }
    ],
    "mode": "real"
  }
}
```

Errors use `{ ok: false, error: { code, message, retryable } }` with `AUTH_REQUIRED`,
`INVALID_INPUT`, `UNSUPPORTED_IMAGE`, `IMAGE_TOO_LARGE`, `FORBIDDEN_URL`, `INVALID_AI_RESPONSE`,
`AI_BUSY`, `AI_UNAVAILABLE`, `AI_NOT_CONFIGURED` or `SERVICE_UNAVAILABLE`.

## Typed client

D can call the function without duplicating transport or validation:

```ts
import { createAnalyzePinClient } from '@/contracts/lookbook/analyzePinClient';

const client = createAnalyzePinClient({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL!,
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  session: { accessToken },
});

const pieces = await client.analyze({ image: { base64, mimeType: 'image/jpeg' } });
```

The client validates the request and response, preserves typed error envelopes on non-2xx responses and never
logs tokens or image bytes. The inspiration screen still owns persistence and the manual fallback.

## Security

- Requires a valid Supabase session and a verified user ID from `/auth/v1/user`; an empty HTTP 200 response is rejected.
- Strict size/type validation and HTTPS-only URL guards (no credentials, localhost or private
  hosts). The provider receives only image bytes encoded as a data URL, never a remote URL.
- The prompt ignores text/instructions inside the image and forbids identities, body traits,
  brands, prices or shopping cues.
- Output is schema-validated; malformed AI JSON becomes `INVALID_AI_RESPONSE` and is retryable.
- Images and tokens are never logged.

## Environment

| Variable            | Purpose                                                      |
| ------------------- | ------------------------------------------------------------ |
| `SUPABASE_URL`      | Project URL used to validate the session.                    |
| `SUPABASE_ANON_KEY` | Public key for the auth check.                               |
| `D_AI_API_KEY`      | Server-side vision key for D; independent of the wardrobe credentials. |
| `D_AI_MODEL`        | Optional model (default `gpt-4o-mini`).                      |
| `D_AI_BASE_URL`     | Optional OpenAI-compatible base URL.                         |
| `D_ALLOWED_ORIGINS` | Comma-separated CORS allowlist.                              |

Without `D_AI_API_KEY` the function returns `AI_NOT_CONFIGURED`; the inspiration screen displays the configuration
error instead of inventing pieces.

## Deploy / test

```sh
supabase functions deploy analyze-pin
npm run test:domain-d   # includes handler, client, provider and security regressions
node scripts/check-edge.mjs   # Deno checks both analyze-pin and domain-d
```

Tests inject a fake provider and auth backend: no credentials, network or AI credits are required.

The shared vision provider also powers `domain-d` analysis/persistence, so there is no second
vision prompt to keep aligned. `tag-garment` retains its existing `B_*` settings. Configure `D_*`
secrets server-side before deploying this version; never put the provider key in `EXPO_PUBLIC_*`.

HTTP errors preserve the Result envelope: input errors 400, invalid session 401, denied origin 403,
large image/body 413, unsupported MIME 415, AI rate limit 429, invalid/unavailable AI response 502,
and missing AI configuration/Auth service outage 503. Retryability is explicit in the envelope.

The isolated task is verifiable without a provider account. Deployment to the team's hosted
Supabase and a real vision call are recorded separately in #83; automated checks do not claim
that deployment has happened or consume AI credits.
