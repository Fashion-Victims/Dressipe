# delete-account Edge Function

Deletes the authenticated user's private storage, domain rows and Supabase Auth user. Runs entirely
server-side with the **service_role** key; the client only sends its session Bearer token.

## Flow (retry-safe order)

1. Verify the session against `/auth/v1/user` and take `userId` from the verified token (never from the body).
2. Remove every object under `<userId>/` in the six private buckets:
   `body-photos`, `avatars`, `tryon-images`, `garment-images`, `inspiration-images`, `look-images`.
3. Delete domain rows by `user_id` (dependency-safe): `looks`, `inspirations`, `wear_events`,
   `outfits`, `garments`, `profiles`, `tryons` (when present); `outfit_items` and
   `wear_event_items` cascade.
4. Delete the Auth user with the Admin API. A `404` means a previous attempt already finished.

If storage or a database delete fails, the handler returns a retryable error **before** deleting
Auth, so the action can be retried. Repeating after a lost response is idempotent (`404` on Auth).

## Security

- Requires a valid session; anonymous calls are rejected.
- Uses `SUPABASE_SERVICE_ROLE_KEY` only inside the Edge Function (auto-injected by Supabase). It is
  never exposed to the app, `.env` or the repository.
- Never logs tokens, service keys or signed URLs.
- CORS can be restricted with `A_ALLOWED_ORIGINS`.

## Deploy

```sh
supabase functions deploy delete-account
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the platform.
Optionally set `A_ALLOWED_ORIGINS`.

## Tests

`tests/domain-a/deleteAccount.test.mjs` (part of `npm run test:domain-a`) injects a fake
storage/PostgREST/Admin backend: session identity, inventory, pagination, retryable failures,
idempotent Auth 404 and configuration checks. No real keys or users are required.

Live verification with two users remains part of #83.
