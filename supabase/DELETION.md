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
|     7 | `tryons`       | A; if the table is not deployed yet the function tolerates `404` |

`outfit_items` and `wear_event_items` are removed through their parent rows. Historical
`wear_event_items.garment_id` has no FK and disappears with its event.

## Storage

Private buckets, prefix `<userId>/`:

- `body-photos`, `tryon-images` (A)
- `garment-images` (B)
- `inspiration-images`, `look-images` (D)

The function lists and deletes every object in the user's folder before deleting rows/Auth. Each
bucket is private and its policies only allow the owner's prefix; `service_role` performs the cleanup.

## Auth

The Admin API deletes the Auth user. A repeated call after success returns `404`, treated as success.
The client then calls `signOut()` and returns to `/welcome`.

## Not included

- Demo read-only restrictions still apply to the demo account; use a real test user for live deletion.
- Deleting a user does not reset global provider quotas or credits already consumed.
- Live validation with two real users is tracked in #83.
