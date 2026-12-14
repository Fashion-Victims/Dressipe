-- Bloque: A · Colores favoritos del perfil
-- Responsable: nagicome03 (US-02 / #13)
--
-- La pantalla "Tu estilo" guarda estilos (style_tags), colores favoritos y ciudad.
-- Campo aditivo: ProfileRef v1.1 añade `favoriteColors?: string[]`; los consumidores v1
-- lo ignoran. Las políticas de profiles (propias y demo de solo lectura) ya cubren la
-- columna nueva.

alter table public.profiles
  add column if not exists favorite_colors text[] not null default '{}';

alter table public.profiles
  drop constraint if exists profiles_favorite_colors_limit;
alter table public.profiles
  add constraint profiles_favorite_colors_limit
  check (cardinality(favorite_colors) <= 12);

alter table public.profiles
  drop constraint if exists profiles_style_tags_limit;
alter table public.profiles
  add constraint profiles_style_tags_limit
  check (cardinality(style_tags) <= 12);

comment on column public.profiles.favorite_colors is
  'Ids de colores favoritos (charcoal, sage, indigo, rose, sun). US-02.';
