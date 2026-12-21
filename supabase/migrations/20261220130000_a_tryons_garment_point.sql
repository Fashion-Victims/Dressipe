-- #90 (A): where the tried garment is in the result image, so the dot of the try-on screen sits
-- on it. Fractions (0–1) of the image width and height, found by a vision call in the tryon
-- Edge Function (service role). Null when unknown: the app then uses an approximate position.
-- Additive: existing rows and v1.1 consumers are unaffected; RLS of tryons is unchanged.

alter table public.tryons
  add column if not exists garment_x real,
  add column if not exists garment_y real;

alter table public.tryons drop constraint if exists tryons_garment_point_range;
alter table public.tryons
  add constraint tryons_garment_point_range check (
    -- Explicit not-null tests: with one side null, "between" is unknown and a check accepts it.
    (garment_x is null and garment_y is null)
    or (
      garment_x is not null and garment_y is not null
      and garment_x between 0 and 1 and garment_y between 0 and 1
    )
  );

comment on column public.tryons.garment_x is
  'Horizontal centre of the tried garment in the result image (0 = left, 1 = right).';
comment on column public.tryons.garment_y is
  'Vertical centre of the tried garment in the result image (0 = top, 1 = bottom).';
