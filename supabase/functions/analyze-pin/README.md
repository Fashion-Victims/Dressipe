# analyze-pin Edge Function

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
- `url` is for a safe, public HTTPS image. The client must still validate imports (see #60).
- Limits: JPG/PNG/WebP, decoded size ≤ 6 MB, max 12 pieces.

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

The client validates the request and response, maps auth/network/AI errors to typed codes and never
logs tokens or image bytes. The inspiration screen still owns persistence and the manual fallback.

## Security

- Requires a valid Supabase session (checked against `/auth/v1/user`).
- Strict size/type validation and HTTPS-only URL guards (no credentials, localhost or private
  hosts). The provider never receives an internal URL from us.
- The prompt ignores text/instructions inside the image and forbids identities, body traits,
  brands, prices or shopping cues.
- Output is schema-validated; malformed AI JSON becomes `INVALID_AI_RESPONSE` and is retryable.
- Images and tokens are never logged.

## Environment

| Variable            | Purpose                                                      |
| ------------------- | ------------------------------------------------------------ |
| `SUPABASE_URL`      | Project URL used to validate the session.                    |
| `SUPABASE_ANON_KEY` | Public key for the auth check.                               |
| `B_AI_API_KEY`      | Server-side vision provider key (shared with `tag-garment`). |
| `B_AI_MODEL`        | Optional model (default `gpt-4o-mini`).                      |
| `B_AI_BASE_URL`     | Optional OpenAI-compatible base URL.                         |
| `B_ALLOWED_ORIGINS` | Comma-separated CORS allowlist.                              |

Without `B_AI_API_KEY` the function returns `AI_NOT_CONFIGURED`; the inspiration screen should offer
capture/manual fallback instead of inventing pieces.

## Deploy / test

```sh
supabase functions deploy analyze-pin
npm run test:domain-b   # includes tests/domain-b/analyze-pin.test.mjs
```

Tests inject a fake provider and auth backend: no credentials, network or AI credits are required.
