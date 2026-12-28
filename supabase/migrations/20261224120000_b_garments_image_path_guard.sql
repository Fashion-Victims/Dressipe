-- Bloque: B · Integridad de la ruta privada de la imagen de prenda
-- Responsable: elenaalmansacampos (#83/#91)
--
-- `image_path` debe vivir en la carpeta privada de su dueña (`<user_id>/...`). Sin esta
-- restricción, una fila propia podía apuntar a la imagen de otra usuaria y funciones con
-- service_role (p. ej. tryon) podían leerla saltándose RLS.
--
-- Se permiten subcarpetas (el seed usa `<uuid>/garments/...`) y se rechazan URLs,
-- traversal y caracteres ambiguos. Los datos existentes ya cumplen el formato.

alter table public.garments drop constraint if exists garments_image_path_own;
alter table public.garments
  add constraint garments_image_path_own check (
    image_path like user_id::text || '/%'
    and length(image_path) > length(user_id::text) + 1
    and image_path !~ '\.\.'
    and image_path !~ '[%\\?#]'
    and image_path !~ '://'
  );
