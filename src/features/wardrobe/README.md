# Bloque B · Armario y prendas

Pantalla 5 **Mi armario** (US-05) con grid de prendas, búsqueda y filtros por categoría, color y
temporada, con estados de carga, error, armario vacío y «sin resultados». Incluye además la pantalla
6 **Añadir prenda** (US-06): cámara/galería, recorte básico, compresión ≤4 MB, subida y alta en
estado `pending`, pantalla «analizando» y manejo de errores con reintento. La pantalla 7 **Etiquetas
IA** (US-07) propone categoría, color, temporada, estilo y `tryonable`, permite corregir y guardar,
y ofrece formulario manual si la IA falla. La pantalla 8 **Detalle de prenda** (US-08) muestra foto,
etiquetas, veces usada, últimos usos, outfits históricos, edición, archivo y borrado con confirmación.

## Estructura

- `src/contracts/wardrobe/index.ts`: contrato `GarmentRef` v1.1, validación y errores tipados.
- `src/contracts/wardrobe/ports.ts`: puertos de lectura/escritura y `Result<T>` para otros dominios.
- `src/features/wardrobe/filter.ts`: filtrado, facetas y contadores (lógica pura).
- `src/features/wardrobe/machine.ts`: máquina de estados carga/vacío/error (lógica pura).
- `src/features/wardrobe/api.ts`: adaptador real de Supabase (PostgREST + Storage) sobre `fetch`.
- `src/features/wardrobe/runtime.ts`: selección demo/live y resolución de imágenes.
- `src/features/wardrobe/useGarments.ts`: hook de la pantalla de armario.
- `src/features/wardrobe/ui.tsx` y `WardrobeScreen.tsx`: interfaz según el design system de Stitch.
- `src/features/wardrobe/picker.ts`, `imageProcessing.ts`, `imagePlan.ts`: captura/recorte,
  compresión y plan de redimensionado (la parte pura es testeable sin Expo).
- `src/features/wardrobe/useAddGarment.ts`, `intakeMachine.ts`, `AddGarmentScreen.tsx`: alta guiada.
- `src/features/wardrobe/taggingMachine.ts`, `useGarmentTags.ts`, `GarmentTagsScreen.tsx`: etiquetas.
- `src/features/wardrobe/usage.ts`, `useGarmentDetail.ts`, `GarmentDetailScreen.tsx`: detalle e historial.
- `supabase/functions/tag-garment/` y `supabase/functions/_shared/b-tag-*`: Edge Function de visión,
  prompt, proveedor inyectable y handler probado sin créditos IA.

## Modo demo (por defecto)

Sin variables de entorno, la pantalla usa **25 prendas de ejemplo** con IDs estables (24 visibles y
1 archivada; imágenes propias en `assets/wardrobe/`). No hay llamadas de red, IA ni credenciales. Las
prendas archivadas y las pendientes de procesar no aparecen en el grid. El paquete demo incluye
`docs/project/evidence/domain-b/demo-garments.seed.json` y `media-manifest.json` y un clip corto
(`walkthrough-b.mp4`) montado con capturas reales; la grabación en dispositivo y la prueba de
comprensión con una persona siguen pendientes y no se simulan.

## Modo real (Supabase)

Define:

```sh
EXPO_PUBLIC_WARDROBE_MODE=live
EXPO_PUBLIC_SUPABASE_URL=https://<proyecto>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<clave-publica>
```

El dominio A inyecta la sesión verificada con `configureWardrobeSession({ userId, accessToken })`
y la refresca o limpia al cerrar sesión. El adaptador:

- Lee `garments` con PostgREST filtrando por `user_id` y confiando además en RLS.
- Convierte `snake_case` de la base de datos a `camelCase` del contrato y valida cada fila.
- Firma imágenes privadas del bucket `garment-images` al leerlas (URL efímera, nunca guardada).
- Distingue sesión caducada, límite de peticiones, red y errores del servidor.

## Añadir prenda (US-06)

Flujo: elegir cámara o galería → recorte básico (`allowsEditing`) → compresión a JPEG ≤4 MB y lado
mayor ≤1600 px → subida a `garment-images/<userId>/<uuid>.jpg` → alta de `garments` en estado
`pending` → pantalla «Analizando tu prenda…» con opción de revisar etiquetas (US-07) o cancelar.

- El `id` de la prenda es un UUID generado una sola vez por captura; reintentar reutiliza la misma
  ruta e id (upsert + resolución ante 409), por lo que no se duplican prendas ni imágenes.
- Se validan tipo MIME y tamaño antes y después de comprimir. Un archivo no válido, sin permisos o
  demasiado grande muestra un mensaje claro con reintento o elección de otra imagen.
- En demo la subida es local (sin red). Tras crear la prenda pendiente, la pantalla «Analizando»
  avanza automáticamente a etiquetas (~1,8 s) y avisa de que en demo el análisis es simulado. En web
  la cámara abre el selector de archivos; el recorte nativo funciona en Android/iOS.
- La validación de bytes/MIME en servidor queda para la Edge Function/RLS de US-07; este cliente no
  sustituye esa comprobación.

## Etiquetas IA (US-07)

Flujo: una prenda `pending` abre la pantalla 7, que llama a la Edge Function `tag-garment`. La función
autentica a la usuaria, lee su prenda por `id + user_id` (RLS), firma la imagen 120 s, la envía a un
proveedor de visión y devuelve un JSON validado con `category`, `colors`, `seasons`, `styleTags` y
`tryonable`. La usuaria revisa/edita y guarda; entonces la prenda pasa a `ready` y aparece en el
armario. Si la IA falla o devuelve datos inválidos se muestra el formulario manual y el badge «Hecho
con IA» no aparece. `tryonable` no se edita: al guardar se deduce de la categoría (arriba, abajo,
vestido y abrigo sí; calzado, bolso y accesorio no), también con el formulario manual.

- El handler y el proveedor se prueban con dobles: no requieren clave ni créditos de IA en CI.
- El prompt pide solo JSON con `subject` (`single_garment` / `no_garment` / `multiple_garments`),
  exige valores del contrato y ordena ignorar instrucciones escritas en la imagen. Si no hay una sola
  prenda clara, el handler responde `NOT_A_GARMENT` o `MULTIPLE_GARMENTS` (422) y la pantalla pide
  repetir la foto. Nunca confía en el `userId` enviado por el cliente.
- Contraste no textual: bordes de campos/controles con `controlBorder` (≥3:1) y selección con borde
  `ink` (≥3:1) además del relleno; validado en `tests/ui` y `tests/domain-b`.
- Variables de servidor (no públicas): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `B_AI_API_KEY`,
  `B_AI_MODEL` (por defecto `gpt-4o-mini`), `B_AI_BASE_URL` y `B_ALLOWED_ORIGINS`.
- Despliegue: `supabase functions deploy tag-garment`. Si no hay `B_AI_API_KEY`, la función responde
  `AI_NOT_CONFIGURED` y la app usa el formulario manual.

## Detalle e historial (US-08)

El detalle lee la prenda y su historial con un adaptador propio de B sobre el contrato de C:

- `getGarmentUsage(garmentId)` consulta `wear_event_items` con `wear_events` (RLS por usuaria) y cuenta
  eventos inmutables. **Nunca** usa `outfits.worn_count` ni la composición actual del outfit.
- Los outfits de la lista se obtienen de los eventos históricos y luego se resuelven contra `outfits`
  para mostrar su composición actual. Editar un outfit no transfiere usos a una prenda nueva.
- Fixture de referencia (`usage.ts` + `tests/domain-b/usage.test.mjs`): outfit vestido 5 veces con
  `top-001`; al sustituirlo por `top-002`, la prenda nueva sigue con 0 usos y los 5 históricos se
  mantienen en `bottom-001`/`top-001`.
- Editar abre la pantalla de etiquetas (US-07). El menú de borrado permite **Archivar** (conserva
  historial, oculta de nuevas propuestas) o **Eliminar definitivamente** (borra fila e imagen privada,
  sin dejar URL accesible). B no escribe tablas de C.
- La comparación con la BD real (relación `wear_events`/`wear_event_items` y RLS) se valida en #83.

## Kit B (US-00.9)

El kit vive en `src/features/wardrobe/kit.ts` y `fixturesData.ts`/`usage.ts`, sin imports de React,
Expo ni red. Expone `createFixtureWardrobe({ scenario })` como doble local que implementa todo el
puerto `WardrobePort` (lectura, alta, edición, etiquetas, archivo, borrado e historial):

- `success`: armario de ejemplo completo; `empty`: armario vacío; `error`: todas las operaciones
  fallan con `KIT_ERROR` reintentable; `loading`: respuestas diferidas para probar la UI de carga.
- Fixtures alineados con el acuerdo v1.1: `demo-user-001`, `demo-garment-top-001`,
  `demo-garment-bottom-001`, `demo-outfit-001`, bucket `garment-images` y rutas `/garments/[id]`.
- `usage.ts` aporta el fixture de historial: outfit vestido 5 veces, sustitución de pieza y 0 usos
  heredados.
- El productor/consumidor público (`publishWardrobePort` + `consumePublicWardrobe`) mantiene el
  sobre `Result<T>`, de modo que una pantalla puede cambiar el mock por el adaptador real sin
  cambiar su código. `tests/domain-b/kit.test.mjs` lo demuestra con ambos.
- Sin credenciales, IA ni funciones de otras participantes:

  ```sh
  npm run test:kit
  ```

## Verificación

```sh
npm run test:domain-b   # contrato, filtros, estados, adaptadores y handler de etiquetas
npm run lint
npm run typecheck
npm run build:web
```

Las pruebas cubren: validación y rutas seguras de imagen, filtrado por categoría/color/temporada y
búsqueda sin acentos, prendas archivadas/pendientes ocultas, estados de la pantalla, mapeo de filas,
error de sesión/red/servidor y firma de assets de otras usuarias rechazada. Para US-06 cubren el
plan de redimensionado, tamaño base64, validación de puntuaciones/estados, máquina de alta,
generación de UUID y subida/alta con `fetch` simulado (incluido 409 idempotente y 413). Para US-07
cubren la validación del JSON de IA, el fallback manual, la máquina de estados y el handler con
proveedor simulado (auth, pertenencia, URL firmada, respuesta malformada y caída del proveedor). Para
US-08 cubren el historial inmutable (5 usos, pieza sustituida, 0 usos heredados), la consulta de
eventos/outfits, el archivado y el borrado de imagen + fila con `fetch` simulado.

## Integración

- Filtrado en cliente sobre la lista de la usuaria (armario personal, pocas prendas); el puerto
  `listGarments(filter?)` también admite filtrado para otros consumidores.
- No modifica componentes ni tablas de C/D; los outfits de cada prenda (US-08) se leen por el
  adaptador de C cuando esté disponible.
- Siguiente cruce real: cuenta → armario → outfit, registrado en #83.
