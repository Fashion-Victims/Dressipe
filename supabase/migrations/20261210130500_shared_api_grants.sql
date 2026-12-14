-- Bloque: shared · Grants explícitos para la Data API
-- Responsable: cdecaprio (US-00.5 / #6)
--
-- `api.auto_expose_new_tables = false` en config.jsonc obliga a conceder permisos de
-- tabla de forma explícita. Las migraciones de A y B fueron escritas con el valor por
-- defecto (auto-expose) y no incluían grants; sin ellos PostgREST devuelve 401/403
-- aunque la RLS sea correcta. C y D ya conceden los suyos en sus migraciones.
--
-- La RLS sigue siendo la que limita filas: estos grants solo abren la puerta de la
-- tabla a los roles expuestos.

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.garments to authenticated;

grant all on public.profiles to service_role;
grant all on public.garments to service_role;
grant all on public.outfits to service_role;
grant all on public.outfit_items to service_role;
grant all on public.wear_events to service_role;
grant all on public.wear_event_items to service_role;
grant all on public.inspirations to service_role;
grant all on public.looks to service_role;

grant execute on function public.c_mark_outfit_worn(uuid, text) to service_role;
grant execute on function public.d_save_look(text, text[], jsonb, text, text) to service_role;
