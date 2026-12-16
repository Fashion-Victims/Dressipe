# Account deletion inventory

`delete-account` (#72) removes everything owned by the authenticated user. This is the canonical
inventory; keep it in sync with the migrations.

## Database

All user-owned tables reference `auth.users(id) on delete cascade`, so deleting Auth also removes
them. The function deletes them explicitly first (service_role bypasses RLS) in a safe order:

| Order | Table          | Notes                                                            |
| ----: | -------------- | ---------------------------------------------------------------- |
|     1 | `looks`        | D                                                                |
|     2 | `inspirations` | D                                                                |
|     3 | `wear_events`  | C; `wear_event_items` cascade                                    |
|     4 | `outfits`      | C; `outfit_items` cascade                                        |
|     5 | `garments`     | B                                                                |
|     6 | `profiles`     | A                                                                |
|     7 | `tryons`       | A; deployed and included in the hosted deletion check             |

`outfit_items` and `wear_event_items` are removed through their parent rows. Historical
`wear_event_items.garment_id` has no FK and disappears with its event.

## Storage

Private buckets, prefix `<userId>/`:

- `body-photos`, `tryon-images` (A)
- `garment-images` (B)
- `inspiration-images`, `look-images` (D)

The function paginates and recursively lists virtual folders, then deletes every owned object before deleting rows/Auth. Each
bucket is private and its policies only allow the owner's prefix; `service_role` performs the cleanup.

## Auth

The Admin API deletes the Auth user. An Admin API `404` is treated as success. After deletion,
the old user token is rejected with `401` on a new request to the Edge Function.
The client then calls `signOut()` and returns to `/welcome`.

## Not included

- The endpoint rejects the shared demo identity before any privileged storage/database operation.
- Deleting a user does not reset global provider quotas or credits already consumed.
- Hosted validation on 16 December used two temporary users: nested objects in all five buckets,
  A/B/C/D rows, including `tryons`, and Auth were deleted for the caller while the other account,
  its try-on rows and images remained. Try-on fixtures used `live=false`; no provider jobs started.
  Reproduce with `node scripts/verify-hosted-integration.mjs --hosted-dressipe`; credentials remain
  in the authenticated personal Supabase CLI and all temporary data is cleaned up.
