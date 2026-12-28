# Bloque C — Outfits, tiempo y registro de uso

Contrato v1.1 de C (US-00.10 / #86): propuestas de outfits, detalle, guardado, sustitución de
prendas, outfits por prenda, registro de uso inmutable e idempotente, geocoding y tiempo. Este kit
prepara los puertos y las pruebas; las pantallas 4 y 9 usan dobles locales, y 10-11 llegan en F1.

## Estructura

- `src/contracts/outfits/index.ts`: tipos públicos (`OutfitRef`, `OutfitDraft`, `WearEvent`,
  `MarkedWear`, `CityRef`…), validación estricta y `DomainError`/`Result`.
- `src/contracts/outfits/ports.ts`: puerto interno de C, frontera pública `Result<T>` y puertos
  ajenos (`GarmentCatalogPort`, `ProfileLookupPort`, `TryonRequestPort`, `SaveLookRequestPort`).
- `src/contracts/weather/index.ts` y `ports.ts`: ciudad, tiempo, etiquetas y climatología pura.
- `src/features/outfits/suggest.ts`: motor determinista de propuestas (sin LLM).
- `src/features/outfits/mock.ts`: implementación en memoria con escenarios
  `success | empty | error | loading`.
- `src/features/outfits/doubles.ts`: dobles locales de A/B/D; registran lo que reciben y nunca
  importan sus módulos.
- `src/features/outfits/handoff.ts`: escenario productor/consumidor C → A (try-on) y C → D (look).
- `src/features/outfits/harness.ts`: arnés aislado con todos los dobles y el mock.
- `src/features/outfits/api.ts` y `http.ts`: adaptador real (PostgREST + RPC atómicas) con sesión inyectada.
- `supabase/migrations/20261216120000_c_atomic_outfit_writes.sql`: RPC `c_save_outfit` y
  `c_replace_garment` (#51); escribe outfit + piezas en una sola transacción.
- `src/features/outfits/runtime.ts`: selección `fixture`/`live` sin cambiar las pantallas.
- `src/lib/weather/mock.ts`, `openMeteo.ts` y `fixtures.ts`: mock, adaptador HTTP real y datos demo.
- `src/lib/weather/service.ts`: servicio de geocoding/tiempo con caché por ubicación redondeada,
  reutilización de dato reciente y fallback al último dato válido con fecha visible.
- `supabase/functions/suggest-outfits/`: Edge Function de US-10 (#50). Handler puro, prompt,
  proveedor LLM inyectable y validación de salida; fallback determinista sin créditos en pruebas.
- `src/features/outfits/whatToWearModel.ts`: reglas puras de US-09 (#48): ocasiones, ánimo,
  validación mínima por categoría sobre `GarmentRef[]` y texto del tiempo.
- `src/features/outfits/useWhatToWear.ts`: composición de perfil, armario propio y tiempo
  automático (caché/fallback) con dobles inyectables.
- `src/features/outfits/WhatToWearScreen.tsx`: UI de ocasión y tiempo (#47) según el diseño Stitch;
  aviso cuando faltan prendas y CTA a propuestas.
- `assets/outfits/outfit-demo.png`: imagen sintética propia (sin personas reales).

## Datos demo

IDs compartidos de #1: `demo-user-001`, `demo-garment-top-001`, `demo-garment-bottom-001` y
`demo-outfit-001`. El outfit demo tiene 5 eventos de uso inmutables; dos outfits, diez prendas
(solo algunas visibles), cuatro ciudades y clima frío, cálido y lluvioso. No hay llamadas de red,
IA ni credenciales.

## Comandos reproducibles

```sh
npm run test:domain-c     # contrato, escenarios, hand-off, adaptadores reales y servicio de tiempo
npm run test:contracts    # manifest 1.1, documentación y referencia de historial
npm run typecheck
npm run lint
npm run check:project
npm run check:migrations
```

Los tests de `tests/domain-c/` no necesitan Supabase, claves ni funciones de otras participantes.
`adapters.test.mjs` y `weather.service.test.mjs` sustituyen `fetch`/proveedores por dobles:
comprueban serialización, cabeceras, sin resultados, red lenta/fallo, repetición, caché por
ubicación redondeada y fallback al último dato con fecha. **No demuestran RLS, Auth ni
transacciones reales**. Eso se verifica en F1/#83 y en la tarea de calidad #92.

### US-09: ¿Qué me pongo?

La pantalla ofrece ocasiones (trabajo, cita, casual, fiesta, deporte) y ánimo opcional, y carga el
tiempo automáticamente desde la ciudad del perfil con el servicio con caché. La validación de #48
solo usa `GarmentRef[]`: exige parte de arriba + abajo o vestido, y avisa si faltan prendas base o calzado, o hay
pocas prendas listas (falta de calzado incluida). Los archivados, pendientes y ajenos se ignoran. `what-to-wear.model.test.mjs`
y `what-to-wear.screen.test.mjs` cubren listas vacías/incompletas, sin ciudad, fallo con y sin
fallback y carga de datos con dobles. Se ejecuta con:

```sh
npm run test:domain-c    # sin red ni credenciales
npm run test:contracts
npm run check:project
npm run check:migrations
npx eslint "src/features/outfits/WhatToWearScreen.tsx" "src/features/outfits/useWhatToWear.ts" "src/features/outfits/whatToWearModel.ts" "src/app/(tabs)/what-to-wear.tsx" "tests/domain-c/what-to-wear.*.test.mjs"
```

`npx tsc --noEmit` pasa en la integración actual. La comprobación cruzada de estas pantallas
con perfil/armario reales de A/B y Open-Meteo queda pendiente de #83 y #92.

### US-10.1: Edge Function `suggest-outfits` (#50)

La función obtiene la usuaria del JWT, lee su perfil y armario por RLS y usa la ciudad de la
petición o del perfil para cargar el tiempo con Open-Meteo. El proveedor LLM es inyectable y su
salida se valida estrictamente: solo IDs propios, activos y combinables; sin campos extra ni
duplicados. Ante ausencia de clave, timeout, red caída o JSON inválido se usa `suggest.ts` como
fallback y la respuesta indica `source: "fallback"` y `fallbackReason`. Un armario vacío devuelve
`INSUFFICIENT_WARDROBE`. `tests/domain-c/suggest-function.test.mjs` cubre éxito, ID ajeno, timeout,
tiempo no disponible, armario vacío y seguridad, usando `fetcher`, IA y tiempo falsos: sin red,
credenciales ni créditos IA. El contrato y las variables de entorno están en
`supabase/functions/suggest-outfits/README.md`.

Cada propuesta consume además un **cupo de 30 por usuaria y ventana de 24 h**: antes de llamar a
la IA la función ejecuta `public.c_suggest_quota` (`20261228120000_c_suggest_quota.sql`), que
registra la petición en `suggest_requests` y levanta `QUOTA_EXCEEDED` (429) al llegar al tope. La
usuaria demo no consume cupo y, si la RPC aún no está desplegada o falla, se sigue sin tope
(fail-open). El tope se prueba en `supabase/tests/c_suggest_quota.test.sql` (pgTAP) y en los tres
tests nuevos de `tests/domain-c/suggest-function.test.mjs`.

```sh
npm run test:domain-c    # incluye suggest-function.test.mjs
npm run test:rls         # supabase/tests/c_suggest_quota.test.sql
npm run check:migrations
npm run check:project
```

### US-10.2: persistencia atómica e historial inmutable (#51)

Las migraciones de C crean `outfits`, `outfit_items`, `wear_events` y `wear_event_items` con RLS, y
tres RPC `SECURITY DEFINER`: `c_save_outfit`, `c_replace_garment` y `c_mark_outfit_worn`. Las tres
resuelven la usuaria desde el JWT, comprueban propiedad/estado de las prendas y escriben todas las
filas en una sola transacción. El historial de uso guarda una instantánea de `garmentIds` y `occurred_at`;
`(user_id, idempotency_key)` es único, el reintento idéntico devuelve `replayed: true` y un payload
distinto con la misma clave produce `IDEMPOTENCY_CONFLICT`. Editar o borrar el outfit no altera el
pasado. La cuenta demo es de solo lectura también en las RPC.

`tests/domain-c/database.test.mjs` ejecuta las migraciones reales sobre PostgreSQL embebido
(PGlite, ya declarado como dependencia de desarrollo) con roles y claims simulados: cubre RLS,
atomicidad, rollback, idempotencia, inmutabilidad y demo. `tests/domain-c/adapters.test.mjs`
comprueba que el adaptador live usa una sola RPC por escritura. Sin Supabase externo, red ni
credenciales.

```sh
npm install             # instala PGlite si el entorno está limpio
npm run test:domain-c   # incluye database.test.mjs y adapters.test.mjs
npm run test:contracts
npm run check:migrations
npm run check:project
```

### US-10.3: pantalla de 3 propuestas, regenerar y carga (#52)

La ruta `/outfits/suggestions` recibe `occasion` y `mood` desde ¿Qué me pongo? y también admite
abrirse sin parámetros (cae a `casual` / `comodo`). La pantalla:

- `src/features/outfits/suggestionsModel.ts` (puro): resuelve ocasión/ánimo, normaliza las
  propuestas (máximo 3, solo prendas propias `ready` y no archivadas, sin duplicados), construye
  las tarjetas con título corto por colores, explicación y etiquetas de categoría, y calcula la
  rotación al regenerar.
- `src/features/outfits/useSuggestionsScreen.ts`: carga perfil, armario propio, tiempo (con el
  mismo servicio y fallback de US-09) y pide las propuestas al puerto `suggestOutfits` con
  `limit: 3`, la ocasión resuelta y la ciudad del perfil. Expone estados de carga, listo, error y
  armario insuficiente. Las funciones `loadSuggestionsContext`, `requestSuggestions`,
  `loadSuggestionsScreenData` y `saveSuggestionCard` se prueban sin montar React.
- `src/features/outfits/SuggestionsScreen.tsx` y `src/app/outfits/suggestions.tsx`: estado de
  carga («Creando tus N looks…» con N tarjetas esqueleto, o «Creando tu look…» si solo cabe uno;
  N lo calcula `maxLooksFor` sobre el armario propio, y sin el armario aún no se promete ningún
  número), tarjetas de look con miniatura, categoría,
  colores, explicación («Por qué funciona») y acción «Ver outfit». Al pulsar «Ver outfit» se guarda
  la propuesta con `saveOutfit` y se navega a `/outfits/[id]` con el id devuelto. «Regenerar» vuelve
  a pedir propuestas; si el motor determinista devuelve exactamente las mismas, rota su orden para
  ofrecer otra primera opción sin inventar prendas. El botón queda deshabilitado y muestra
  «Regenerando…» mientras dura la petición.
- `src/features/outfits/demoAssets.ts`: miniaturas estáticas de las prendas demo de C; si una
  prenda no tiene miniatura local se usa `imagePath` cuando es una URI pública/local y, si no, un
  marcador por categoría. En live `imagePath` es una ruta privada de Storage, así que
  `src/integration/garmentImage.ts` la firma (bucket `garment-images`) y la vista la recibe como
  `uri` a través de `resolveGarmentImages`. Las propuestas del mock ya solo usan prendas de la
  usuaria de la sesión.

Pruebas aisladas (sin red, credenciales ni créditos IA): `tests/domain-c/suggestions.model.test.mjs`
y `tests/domain-c/suggestions.screen.test.mjs`.

```sh
npm run test:domain-c
npm run test:contracts
npx eslint "src/features/outfits/suggestionsModel.ts" "src/features/outfits/useSuggestionsScreen.ts" "src/features/outfits/SuggestionsScreen.tsx" "src/features/outfits/demoAssets.ts" "src/features/outfits/mock.ts" "src/features/outfits/useWhatToWear.ts" "src/app/outfits/suggestions.tsx" "tests/domain-c/suggestions.*.test.mjs"
npx tsc --noEmit
```

### US-11.1: detalle de outfit y cambio de prenda (#55)

La ruta `/outfits/[id]` deja de ser un placeholder:

- `src/features/outfits/outfitDetailModel.ts` (puro): construye la vista del outfit con sus
  prendas (categoría, colores, imagen y estado), explicación, ocasión y número de usos. Las
  prendas archivadas o que ya no están en el catálogo se siguen mostrando para conservar el
  historial, marcadas como no disponibles, y nunca se ofrecen como recambio. `replacementOptions`
  propone solo prendas propias, `ready`, no archivadas, de la misma categoría y que no estén ya
  en el outfit, priorizando las que comparten etiquetas de estilo. `validateReplacement` rechaza
  antes de llamar al puerto cualquier cambio inválido (ajena, archivada, pendiente, repetida, de
  otra categoría o inexistente).
- `src/features/outfits/useOutfitDetail.ts`: carga el outfit y el catálogo propio
  (`loadOutfitDetailData`) y expone `changeGarment` (`changeOutfitGarment`) con estados de carga,
  error y reintento; los fallos del puerto se devuelven como mensaje sin perder el outfit.
- `src/features/outfits/OutfitDetailScreen.tsx` y `src/app/outfits/[id].tsx`: cabecera con
  ocasión y usos, tarjeta «Por qué funciona», avisos para prendas archivadas o no disponibles,
  lista «En este look» con miniatura y botón «Cambiar» por prenda, y panel de sustitución con
  alternativas de la misma categoría (o CTA para añadir prenda si no hay). Al cambiar una prenda
  se actualiza el outfit y se avisa de que las próximas propuestas usarán la nueva prenda
  mientras el historial de usos no cambia. Miniaturas en `outfitDetailAssets.ts`.
- Pruebas aisladas (sin red, credenciales ni créditos IA): `tests/domain-c/outfit-detail.model.test.mjs`
  y `tests/domain-c/outfit-detail.screen.test.mjs`.

```sh
node --experimental-strip-types --test tests/domain-c/outfit-detail.model.test.mjs tests/domain-c/outfit-detail.screen.test.mjs
npm run test:domain-c
npm run test:contracts
npx eslint "src/features/outfits/outfitDetailModel.ts" "src/features/outfits/useOutfitDetail.ts" "src/features/outfits/OutfitDetailScreen.tsx" "src/features/outfits/outfitDetailAssets.ts" "src/app/outfits/[id].tsx" "tests/domain-c/outfit-detail.*.test.mjs"
npx tsc --noEmit
```

### US-11.2: registro idempotente de uso y navegación Probar/Guardar (#56)

- **Me lo he puesto**: `registerOutfitWear` valida la petición (`parseMarkOutfitWornRequest`) y
  llama a `markOutfitWorn` con una clave de idempotencia (`createWearKey`, máximo 100 caracteres).
  `createWearKeyStore` reutiliza la clave pendiente mientras la petición falla o se reintenta y la
  descarta tras un éxito, de modo que un nuevo uso cuenta como evento distinto. Si el servidor
  responde `replayed`, la UI lo indica y el contador no sube. El historial de usos es inmutable:
  cambiar una prenda después no modifica los eventos ya registrados (cubierto también en
  `tests/domain-c/database.test.mjs`).
- **Probar**: `planTryon`/`buildTryonRequest` construyen el `TryonRequest` v1.1 (`outfitId` +
  `garmentIds`), `requestOutfitTryon` lo entrega al `TryonRequestPort` (receptor local de A) y la
  pantalla navega a `/tryon/[id]` con el id del outfit. Los errores del receptor se muestran en
  un aviso y no navegan.
- **Guardar**: `buildSaveLookRequest`/`planSaveLook` construyen el `SaveLookRequest` v1.1 con
  `outfitId`, `garmentIds`, `imagePaths` (solo rutas de Storage propias `userId/...` de las
  prendas del outfit) y `suggestedName`; si no hay imágenes propias devuelve un aviso en vez de
  un contrato inválido. `prepareOutfitLook` lo entrega al `SaveLookRequestPort` (receptor local de
  D) y navega a `/lookbook/save` con el contrato serializado en el parámetro `request` (la
  pantalla receptora de D lo valida y pide el nombre; C no importa su código).
- `OutfitDetailScreen.tsx` añade las acciones «Probar», «Guardar» y «Me lo he puesto» con estado
  ocupado, avisos de éxito/error y contador de usos actualizado.
- Pruebas aisladas: `tests/domain-c/outfit-detail.wear.test.mjs` (claves de idempotencia, replay,
  reintento con la misma clave, peticiones a receptores falsos de A y D, rutas y errores). No
  necesitan red, credenciales ni créditos IA; los cruces reales se validan en #83.

```sh
node --experimental-strip-types --test tests/domain-c/outfit-detail.model.test.mjs tests/domain-c/outfit-detail.screen.test.mjs tests/domain-c/outfit-detail.wear.test.mjs
npm run test:domain-c
npm run test:contracts
npx eslint "src/features/outfits/outfitDetailModel.ts" "src/features/outfits/useOutfitDetail.ts" "src/features/outfits/OutfitDetailScreen.tsx" "src/features/outfits/outfitDetailAssets.ts" "src/app/outfits/[id].tsx" "tests/domain-c/outfit-detail.*.test.mjs"
npx tsc --noEmit
```

### US-10.4: errores, respaldo y armario insuficiente (#53)

- **Armario insuficiente**: se distinguen tres casos con `StatusBanner` y copia propia
  (`insufficientCopy`): armario vacío (`empty`), sin combinación base (`missing-base`) y sin
  combinaciones suficientes (`no-combinations`, incluido el error `INSUFFICIENT_WARDROBE` que
  devuelve la Edge Function). La pantalla ofrece «Añadir prenda» → `/garments/new`, «Actualizar
  propuestas» (recarga perfil, armario y tiempo) y «Cambiar ocasión» → `/what-to-wear`. Los
  estados de armario se evalúan antes de llamar al puerto de propuestas.
- **Respaldo si la IA no responde**: si `suggestOutfits` lanza un error (`AI_TIMEOUT`,
  `UNAVAILABLE`, `NETWORK`, `KIT_ERROR`…), devuelve una respuesta mal formada o solo con prendas
  ajenas/archivadas/pendientes/desconocidas, la pantalla usa el motor determinista local
  `suggest.ts` con el armario propio y el tiempo disponible (o el último dato válido si el tiempo
  falla; sin ciudad, el texto dice «sin datos de tiempo»). El resultado se marca con
  `source: 'fallback'` y `fallbackReason`, se muestra el aviso «Propuestas de respaldo» y
  «Regenerar» permite reintentar. El respaldo es inyectable (`deps.fallback`) para las pruebas.
- **Error**: si ni el motor principal ni el respaldo producen propuestas, se muestra el estado de
  error con «Reintentar». Si fallan la carga de perfil o armario, `SuggestionsLoadError` muestra
  el error con «Reintentar». Un fallo de `saveOutfit` al pulsar «Ver outfit» muestra un aviso sin
  perder las tarjetas.
- `tests/domain-c/suggestions.screen.test.mjs` cubre, con dobles y sin red ni créditos IA, el
  armario vacío/incompleto, `INSUFFICIENT_WARDROBE`, fallo de IA con y sin tiempo, tiempo en
  caché, respuesta inválida o con prendas ajenas, fallo del propio respaldo, ausencia de ciudad y
  fallo de carga de perfil.

```sh
npm run test:domain-c
npm run test:contracts
npm run check:project
npm run check:migrations
npx eslint "src/features/outfits/suggestionsModel.ts" "src/features/outfits/useSuggestionsScreen.ts" "src/features/outfits/SuggestionsScreen.tsx" "src/features/outfits/demoAssets.ts" "src/features/outfits/mock.ts" "src/features/outfits/useWhatToWear.ts" "src/app/outfits/suggestions.tsx" "tests/domain-c/suggestions.*.test.mjs"
npx tsc --noEmit
```

## Contrato y comportamiento

- `suggestOutfits`: máximo 5 propuestas, solo prendas `ready` y no archivadas. Sin clima, el texto
  dice explícitamente «sin datos de tiempo»; nunca inventa una observación.
- `saveOutfit`: el `userId` sale de la sesión; el borrador no puede enviarlo. Máximo 8 prendas.
- `replaceGarment`: cambia la composición actual, no el historial.
- `listOutfitsByGarment`: consulta `outfit_items` y filtra por la usuaria de la sesión.
- `listOutfits`: lectura interna (fuera del contrato `OutfitsPort`) ordenada por creación; la
  consume la portada «Hoy» desde `src/integration/todayRuntime.ts` para mostrar los outfits de la
  sesión actual.
- `markOutfitWorn`: usa eventos inmutables; `(userId, idempotencyKey)` es único. Repetir la misma
  clave devuelve `replayed: true` sin incrementar; reutilizarla con otro outfit produce
  `IDEMPOTENCY_CONFLICT`. `wornCount` se deriva de los eventos, no de la composición mutable.
- Errores de dominio habituales: `INVALID_INPUT`, `NOT_FOUND`, `FORBIDDEN`, `INVALID_GARMENTS`,
  `IDEMPOTENCY_CONFLICT`, `DEMO_READ_ONLY`, `SESSION_REQUIRED`, `SESSION_EXPIRED`,
  `WEATHER_UNAVAILABLE`, `RATE_LIMITED`, `NETWORK`, `UNAVAILABLE`.

## Modo real

```sh
EXPO_PUBLIC_OUTFITS_MODE=live
EXPO_PUBLIC_SUPABASE_URL=https://<proyecto>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<clave-publica>
```

El dominio A inyecta `session()` con `{ userId, accessToken }`. Opcionalmente B puede inyectar
`garments`; si no, C lee `garments` por PostgREST bajo RLS. El tiempo usa Open-Meteo (sin clave) y
solo se llama desde `runtime.ts`/servicio en modo live.

Las escrituras de varias filas (`outfits` + `outfit_items`) usan las RPC atómicas de C; ya no hay
compensación client-side. `markOutfitWorn` también es atómico, inmutable e idempotente. RLS, Auth,
cuotas y la prueba con proveedor real quedan para F1/#83.

## Sustitución mock → real

`createFixtureOutfits()` y `createSupabaseOutfits()` implementan el mismo `OutfitsPort`; el mock de
tiempo y Open-Meteo implementan `WeatherPort`/`GeocodingPort`. `createOutfitsRuntime(env, deps)`
elige uno u otro y las pantallas consumen siempre los mismos métodos.
